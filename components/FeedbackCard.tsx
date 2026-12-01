"use client";

import Wallet from "@/components/Wallet";
import { IconCheck } from "@/components/ui/icons";
import type { Feedback } from "@/lib/feedback";
import { cpgUnit, fmtMoney, type Currency } from "@/lib/money";

/**
 * 即时回报: shown right after a save instead of bouncing straight back home.
 * Two computed sentences (this meal's 分/g rank this week; today's gap expressed as the
 * cheapest item in the user's own history). Nothing here is generated or recommended.
 */
export default function FeedbackCard({
  feedback: f,
  overspend,
  currency,
  onDone,
  onMore,
}: {
  feedback: Feedback;
  overspend?: string | null; // 花超提醒: set when this save took today past its budget
  currency?: Currency;
  onDone: () => void;
  onMore: () => void;
}) {
  const met = f.deficit <= 0;
  return (
    <div className="stagger space-y-4" data-testid="feedback">
      <Wallet className="p-5">
        <p className="flex items-center gap-2 text-xs text-brand-900/65">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white [animation:pop_.5s_var(--ease-spring)_.15s_both]">
            <IconCheck className="h-3 w-3" strokeWidth="3" />
          </span>
          已记 {f.saved} 条
        </p>
        {f.rank ? (
          <p className="num mt-3 text-[1.35rem] font-semibold leading-snug" data-testid="feedback-rank">
            这顿 {Math.round(f.rank.cpg)}{cpgUnit(currency)}
            <span className="text-base font-medium text-brand-900/75">
              {f.rank.total > 1 ? ` · 本周第 ${f.rank.rank} 划算(共 ${f.rank.total} 种)` : " · 本周第一条带价格的记录"}
            </span>
          </p>
        ) : (
          <p className="mt-3 text-base font-medium text-brand-900/85" data-testid="feedback-rank">
            {f.unpriced ? "没填价格,这顿不进 分/g 排名" : f.supplement ? "补剂在周报里单列一行,不和食物排名" : "已记入花销"}
          </p>
        )}
        <div className="wallet-pane mt-4 px-4 py-3.5">
          <p className="num text-[1.75rem] font-semibold leading-tight tracking-tight" data-testid="feedback-gap">
            {met ? `今天已到目标 +${Math.round(-f.deficit)} g` : `还差 ${Math.round(f.deficit)} g`}
          </p>
          <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-brand-900/10">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${f.target > 0 ? Math.min(100, (100 * f.eatenMid) / f.target) : 0}%` }} />
          </div>
          <p className="num mt-2 text-xs text-brand-900/60">
            已吃约 {Math.round(f.eatenMid)} / {f.target} g
          </p>
        </div>
      </Wallet>

      {overspend && (
        <div className="rounded-3xl bg-warn-50 p-4 shadow-[inset_0_0_0_1px_rgb(148_69_15/0.14)]" role="status" data-testid="feedback-overspend">
          <p className="text-sm font-medium text-warn-700">{overspend}。</p>
          <p className="mt-1 text-xs text-warn-700/75">已经记上了,不拦你;只是把数告诉你。</p>
        </div>
      )}

      {!met && (
        <div className="card p-4" data-testid="feedback-suggestion">
          {f.suggestion ? (
            <>
              <p className="num text-[15px] font-medium leading-snug text-ink-900">
                约等于 {f.suggestion.portions} 份「{f.suggestion.name}」,约 {fmtMoney(f.suggestion.cost, currency)}
              </p>
              <p className="num mt-1.5 text-xs leading-relaxed text-ink-500">
                按你最近记录里 分/g 最低的一样算({Math.round(f.suggestion.cpg)}{cpgUnit(currency)}
                {f.suggestion.merchant ? `,${f.suggestion.merchant}` : ""});
                {f.suggestion.portions * f.suggestion.proteinMid < f.deficit ? "最多按 3 份算,不够的部分自己掂量。" : "不是建议,只是把差额换成你吃过的东西。"}
              </p>
            </>
          ) : (
            <p className="text-sm leading-relaxed text-ink-500">再记几顿带价格的,这里会把差额换算成你吃过的最便宜的东西。</p>
          )}
        </div>
      )}

      <div className="flex gap-3">
        <button onClick={onMore} className="btn-secondary flex-1 py-3.5">
          再记一条
        </button>
        <button onClick={onDone} className="btn-primary flex-[2] py-3.5">
          回首页
        </button>
      </div>
    </div>
  );
}
