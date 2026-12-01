"use client";

import { useState } from "react";
import { IconChevron, Mark } from "@/components/ui/icons";
import { logEvent, saveSettings } from "@/lib/db";
import { CURRENCIES, DEFAULT_CURRENCY, fmtMoney } from "@/lib/money";
import { buildSettings, proteinTargetFromWeight, weeklyFromDaily } from "@/lib/settings";
import type { Settings } from "@/lib/types";

// Round figures either side of the placeholder; a tap fills the field instead of typing.
const BUDGET_PRESETS = [30, 40, 50, 70];

// First-launch flow: two questions, no account. Weight is optional.
export default function Onboarding({ onDone, onDemo }: { onDone: (s: Settings) => void; onDemo?: () => void }) {
  const [step, setStep] = useState<0 | 1>(0);
  const [weight, setWeight] = useState("");
  const [budget, setBudget] = useState(""); // per day; stored as seven of them

  const target = proteinTargetFromWeight(weight ? Number(weight) : null);

  async function finish() {
    const s = buildSettings({
      weight_kg: weight ? Number(weight) : null,
      weekly_budget_usd: weeklyFromDaily(Number(budget)),
      currency: DEFAULT_CURRENCY,
    });
    await saveSettings(s);
    void logEvent("page_open", { page: "onboarding_done", weight_given: !!weight });
    onDone(s);
  }

  return (
    <div className="stagger flex min-h-[80dvh] flex-col justify-center gap-7 py-6 text-center">
      <div>
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-[1.25rem] bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_18px_30px_-14px_rgb(19_92_68/0.6)]">
          <Mark className="h-8 w-8" />
        </span>
        <p className="mt-4 text-sm font-semibold tracking-wide text-ink-900">蛋白钱包</p>
        <p className="mt-1 text-xs text-ink-500">每一块钱换到多少克蛋白质</p>
        <div className="mt-7 flex justify-center gap-1.5" aria-hidden>
          <span className={`h-1 rounded-full transition-all duration-500 ease-soft ${step === 0 ? "w-8 bg-brand-600" : "w-3 bg-ink-300"}`} />
          <span className={`h-1 rounded-full transition-all duration-500 ease-soft ${step === 1 ? "w-8 bg-brand-600" : "w-3 bg-ink-200"}`} />
        </div>
        <h1 className="mt-5 text-[1.75rem] font-bold leading-tight tracking-tight">
          {step === 0 ? "你的体重是多少?" : "每天吃饭的预算是多少?"}
        </h1>
        <p className="mx-auto mt-2.5 max-w-[30ch] text-sm leading-relaxed text-ink-500">
          {step === 0
            ? "用来算每日蛋白质目标(体重 × 1.6g)。可以跳过,跳过则按 100g/天。"
            : "一天三餐加起来大概花多少。首页按这个数列出今天吃得起的;可以花超,花超了会提醒你。"}
        </p>
      </div>

      {step === 0 ? (
        <div key="weight" className="card rise space-y-4 p-5">
          <label className="flex items-baseline justify-center gap-2">
            <input
              autoFocus
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="70"
              className="num w-32 bg-transparent text-center text-6xl font-semibold tracking-tight outline-none placeholder:text-ink-200"
              aria-label="体重"
            />
            <span className="text-lg text-ink-400">kg</span>
          </label>
          <p className="num text-sm text-ink-500">
            每日蛋白质目标:<b className="font-semibold text-ink-900">{target} g</b>
          </p>
          <button onClick={() => setStep(1)} className="btn-primary w-full py-3.5">
            {weight ? "下一步" : "跳过"}
          </button>
        </div>
      ) : (
        <div key="budget" className="card rise space-y-4 p-5">
          <label className="flex items-baseline justify-center gap-2">
            <span className="text-2xl text-ink-400">{CURRENCIES[DEFAULT_CURRENCY].symbol}</span>
            <input
              autoFocus
              inputMode="decimal"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="40"
              className="num w-32 bg-transparent text-center text-6xl font-semibold tracking-tight outline-none placeholder:text-ink-200"
              data-testid="budget-input"
              aria-label="每天预算"
            />
            <span className="text-lg text-ink-400">/天</span>
          </label>
          {/* One tap instead of typing; any other figure can still be typed above. */}
          <div className="flex justify-center gap-2" data-testid="budget-presets">
            {BUDGET_PRESETS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setBudget(String(v))}
                aria-pressed={Number(budget) === v}
                className={`press num rounded-full px-3.5 py-1.5 text-sm ${
                  Number(budget) === v ? "bg-brand-600 font-semibold text-white" : "bg-ink-50 text-ink-600 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.07)]"
                }`}
              >
                {CURRENCIES[DEFAULT_CURRENCY].symbol}{v}
              </button>
            ))}
          </div>
          <p className={`num text-sm text-ink-500 transition-opacity ${Number(budget) > 0 ? "" : "opacity-0"}`} data-testid={Number(budget) > 0 ? "budget-week-hint" : undefined}>
            一周约 <b className="font-semibold text-ink-900">{fmtMoney(weeklyFromDaily(Number(budget) > 0 ? Number(budget) : 0))}</b>
          </p>
          <button onClick={finish} disabled={!budget || Number(budget) <= 0} className="btn-primary w-full py-3.5">
            开始记录
          </button>
          <button onClick={() => setStep(0)} className="press w-full text-sm text-ink-500">
            返回
          </button>
        </div>
      )}

      {/* 示例数据: a visitor (an interviewer, a curious classmate) can see a filled app in one tap. */}
      {onDemo && (
        <button onClick={onDemo} className="card-quiet press flex w-full items-center gap-3 p-4 text-left" data-testid="demo-button">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink-900">不想填?先看示例</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-ink-500">13 张真实的外卖订单截图,解析之后的样子。随时可以清空,换成自己的。</span>
          </span>
          <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-ink-900 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.09)]">
            看示例
            <IconChevron className="h-3.5 w-3.5 text-ink-400" />
          </span>
        </button>
      )}
    </div>
  );
}
