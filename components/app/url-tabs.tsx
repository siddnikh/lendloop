"use client";

import type { ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlParams } from "@/lib/use-url-param";

export type UrlTab<T extends string> = { value: T; label: string; count?: number };

export function useUrlTab<T extends string>(param: string, values: readonly T[], fallback: T): [T, (value: T) => void] {
  const { searchParams, setParams } = useUrlParams();
  const raw = searchParams.get(param);
  const current = (values as readonly string[]).includes(raw ?? "") ? (raw as T) : fallback;
  return [current, (value: T) => setParams({ [param]: value === fallback ? null : value })];
}

export function UrlTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  children,
}: {
  tabs: UrlTab<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  children?: ReactNode;
}) {
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as T)}>
      <TabsList aria-label={label} className="h-12 max-w-full overflow-x-auto no-scrollbar">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="h-10 px-4">
            {tab.label}
            {tab.count !== undefined ? (
              <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{tab.count}</span>
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>
      {children}
    </Tabs>
  );
}
