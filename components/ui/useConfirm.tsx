"use client";

import { useCallback, useState } from "react";
import Sheet from "./Sheet";

interface Ask {
  title: string;
  body?: string;
  confirmLabel: string;
  danger?: boolean;
}

/**
 * In-app replacement for window.confirm: `const [confirm, confirmNode] = useConfirm()`,
 * render `confirmNode` once, and `await confirm({...})` where the question comes up.
 * Dismissing the sheet any other way counts as "no".
 */
export function useConfirm() {
  const [pending, setPending] = useState<{ ask: Ask; resolve: (ok: boolean) => void } | null>(null);

  const confirm = useCallback((ask: Ask) => new Promise<boolean>((resolve) => setPending({ ask, resolve })), []);

  function settle(ok: boolean) {
    pending?.resolve(ok);
    setPending(null);
  }

  const node = pending ? (
    <Sheet onClose={() => settle(false)} label={pending.ask.title} testId="confirm-sheet">
      <div className="pb-1 pt-1 text-center">
        <h2 className="text-lg font-semibold tracking-tight">{pending.ask.title}</h2>
        {pending.ask.body && <p className="mx-auto mt-1.5 max-w-[30ch] text-sm leading-relaxed text-ink-500">{pending.ask.body}</p>}
      </div>
      <div className="mt-5 flex gap-3">
        <button onClick={() => settle(false)} className="btn-secondary flex-1 py-3.5" data-testid="confirm-no">
          取消
        </button>
        <button
          onClick={() => settle(true)}
          className={`btn-primary flex-1 py-3.5 ${pending.ask.danger ? "bg-danger bg-none" : ""}`}
          data-testid="confirm-yes"
        >
          {pending.ask.confirmLabel}
        </button>
      </div>
    </Sheet>
  ) : null;

  return [confirm, node] as const;
}
