"use client";

import { RotateCcw } from "lucide-react";
import { useEffect } from "react";
import { ActionButton } from "@/components/app/action-button";
import { LinkButton } from "@/components/app/states";
import { Illustration } from "@/components/brand/illustration";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" role="alert" className="mx-auto flex min-h-[60dvh] max-w-2xl flex-col items-center justify-center px-4 py-12 text-center">
      <Illustration name="error" className="mb-6 w-40" />
      <h1 className="font-display text-2xl font-[650] text-balance">Something on this page didn’t load</h1>
      <p className="mt-2 text-sm text-muted-foreground">Your data is safe. Try again, or head back to Browse.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <ActionButton onClick={() => retry()}>
          <RotateCcw aria-hidden="true" />
          Try Again
        </ActionButton>
        <LinkButton href="/tools" variant="outline">
          Go to Browse
        </LinkButton>
      </div>
    </main>
  );
}
