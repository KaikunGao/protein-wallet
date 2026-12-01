"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const CLOSE_MS = 210;
const DISMISS_PX = 96;

/**
 * Bottom sheet. Closes on the backdrop, on Escape, or by dragging the grip down; every
 * route out plays the same exit before `onClose` runs.
 */
export default function Sheet({
  onClose,
  children,
  label,
  testId,
}: {
  onClose: () => void;
  children: React.ReactNode;
  label: string;
  testId?: string;
}) {
  const [closing, setClosing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const close = useCallback(() => {
    setClosing(true);
    window.setTimeout(() => onCloseRef.current(), CLOSE_MS);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  function onDown(e: React.PointerEvent) {
    startY.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (panel.current) panel.current.style.transition = "none";
  }
  function onMove(e: React.PointerEvent) {
    if (startY.current == null || !panel.current) return;
    panel.current.style.transform = `translateY(${Math.max(0, e.clientY - startY.current)}px)`;
  }
  function onUp(e: React.PointerEvent) {
    if (startY.current == null || !panel.current) return;
    const dy = e.clientY - startY.current;
    startY.current = null;
    if (dy > DISMISS_PX) {
      close();
      return;
    }
    panel.current.style.transition = "transform .32s cubic-bezier(0.16, 1, 0.3, 1)";
    panel.current.style.transform = "";
  }

  return (
    <div className={`sheet-backdrop ${closing ? "is-closing" : ""}`} onClick={close} role="dialog" aria-modal aria-label={label}>
      <div ref={panel} className="sheet-panel" onClick={(e) => e.stopPropagation()} data-testid={testId}>
        <div className="sheet-grip" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-hidden />
        {children}
      </div>
    </div>
  );
}
