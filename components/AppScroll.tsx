"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * The page's scroll area. On phones the window scrolls and this is a plain block; on wide
 * screens the column lives in a fixed-height frame and this element scrolls instead. The
 * layout keeps it mounted across routes, so its scroll position is reset on navigation.
 */
export default function AppScroll({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [pathname]);
  return (
    <main ref={ref} id="app-scroll" className="shell-scroll">
      {children}
    </main>
  );
}
