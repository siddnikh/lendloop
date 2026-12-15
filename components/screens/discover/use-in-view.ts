"use client";

import { useEffect, useState, type RefObject } from "react";

// The bottom margin discounts the mobile tab bar (4rem + safe area): an element hidden under it isn't usable.
const ROOT_MARGIN = "0px 0px -88px 0px";

// Starts as `true` so a sticky bar never flashes in before the first observation.
export function useInView(ref: RefObject<Element | null>) {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: ROOT_MARGIN });
    observer.observe(target);
    return () => observer.disconnect();
  }, [ref]);
  return inView;
}
