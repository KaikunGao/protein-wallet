"use client";

import type { HTMLAttributes } from "react";

/**
 * The pale green hero card (see .wallet in globals.css). With a mouse, a soft highlight
 * follows the pointer across it, the way light moves over a card tilted in the hand.
 */
export default function Wallet({ className = "", children, ...rest }: HTMLAttributes<HTMLElement>) {
  function follow(e: React.PointerEvent<HTMLElement>) {
    if (e.pointerType !== "mouse") return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
  }
  return (
    <section className={`wallet ${className}`} onPointerMove={follow} {...rest}>
      {children}
    </section>
  );
}
