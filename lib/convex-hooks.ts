"use client";

import { useClerk } from "@clerk/nextjs";
import { useMutation, useQuery_experimental } from "convex/react";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { errorInfo } from "@/lib/errors";

export function useAppQuery<Query extends FunctionReference<"query">>(
  query: Query,
  args: FunctionArgs<Query> | "skip",
) {
  return useQuery_experimental({ query, args });
}

type MutationOptions<Result> = {
  success?: string | ((result: Result) => string | null) | null;
  // Shown for errors that aren't ConvexErrors, e.g. "Couldn't send your request."
  failure: string;
  onError?: (error: unknown) => void;
  // Validation and conflict errors are shown by the caller next to the field instead of as a toast.
  inlineErrors?: boolean;
};

export function useAppMutation<Mutation extends FunctionReference<"mutation">>(
  mutation: Mutation,
  options: MutationOptions<FunctionReturnType<Mutation>>,
) {
  const mutate = useMutation(mutation);
  const clerk = useClerk();
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const optionsRef = useRef(options);
  const runRef = useRef<(args: FunctionArgs<Mutation>) => Promise<unknown>>(async () => undefined);

  const run = useCallback(
    async (args: FunctionArgs<Mutation>): Promise<FunctionReturnType<Mutation> | undefined> => {
      if (inFlight.current) return undefined;
      inFlight.current = true;
      setPending(true);
      const { success, failure, onError, inlineErrors } = optionsRef.current;
      try {
        const result = await mutate(args);
        const message = typeof success === "function" ? success(result) : success;
        if (message) toast.success(message);
        return result;
      } catch (error) {
        const info = errorInfo(error, `${failure} Check your connection and try again.`);
        if (info.code === "UNAUTHENTICATED") {
          toast.error("Your session ended. Sign in again to pick up where you left off.", {
            duration: Infinity,
            action: { label: "Sign in", onClick: () => clerk.openSignIn({ forceRedirectUrl: window.location.href }) },
          });
        } else if (info.code === "UNKNOWN") {
          console.error(error);
          toast.error(info.message, {
            duration: Infinity,
            action: { label: "Try again", onClick: () => void runRef.current(args) },
          });
        } else if (!inlineErrors) {
          toast.error(info.message, { duration: Infinity });
        }
        onError?.(error);
        return undefined;
      } finally {
        inFlight.current = false;
        setPending(false);
      }
    },
    [mutate, clerk],
  );

  useEffect(() => {
    optionsRef.current = options;
    runRef.current = run;
  });

  return { run, pending };
}
