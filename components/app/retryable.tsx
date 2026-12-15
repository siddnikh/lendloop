"use client";

import { createContext, useContext, useReducer, type ReactNode } from "react";

const RetryContext = createContext<(() => void) | null>(null);

// Remounting the subtree re-subscribes its Convex queries, which is how "Try Again" re-runs a failed load.
export function Retryable({ children }: { children: ReactNode }) {
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);
  return (
    <RetryContext.Provider value={retry}>
      <RetryKey key={attempt}>{children}</RetryKey>
    </RetryContext.Provider>
  );
}

function RetryKey({ children }: { children: ReactNode }) {
  return children;
}

export function useRetry() {
  return useContext(RetryContext);
}
