"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A number that runs to its value instead of jumping. Whole numbers are shown on the way
 * and the exact value on the last frame, so money never flickers through odd decimals.
 */
export default function CountUp({
  value,
  format = (n) => String(Math.round(n)),
  duration = 800,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(0);
  const at = useRef(0); // where the number currently stands, so a change mid-run starts from there

  useEffect(() => {
    const from = at.current;
    const delta = value - from;
    const still = delta === 0 || duration <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    if (still) {
      raf = requestAnimationFrame(() => {
        at.current = value;
        setShown(value);
      });
      return () => cancelAnimationFrame(raf);
    }
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      const v = p < 1 ? Math.round(from + delta * eased) : value;
      at.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <>{format(shown)}</>;
}
