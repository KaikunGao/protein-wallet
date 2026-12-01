"use client";

import { useCallback, useEffect, useState } from "react";
import { getSettings, listAllEvents, listMealsByWeek, logEvent } from "@/lib/db";
import { addDays, dayKey, fmtDate, startOfWeek } from "@/lib/dates";
import { cpgUnit, fmtMoney } from "@/lib/derive";
import { CURRENCIES, currencyOf } from "@/lib/money";
import { renderWeeklyShareImage } from "@/lib/share-image";
import { buildWeeklyReport, type WeeklyReport } from "@/lib/weekly";
import type { Settings } from "@/lib/types";
import Wallet from "@/components/Wallet";
import CountUp from "@/components/ui/CountUp";
import PageHeader from "@/components/ui/PageHeader";
import PageSkeleton from "@/components/ui/Skeleton";
import Toast from "@/components/ui/Toast";
import { IconChevron, IconChevronLeft, IconShare } from "@/components/ui/icons";

export default function WeeklyPage() {
  const [offset, setOffset] = useState(0); // 0 = this week, -1 = last week
  const [settings, setSettings] = useState<Settings | null | undefined>(undefined);
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [share, setShare] = useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // 决策改变 (PRD 成功指标): the user's one-tap answer for the week on screen; null = not answered.
  const [changed, setChanged] = useState<boolean | null>(null);

  const load = useCallback(async (off: number) => {
    const s = await getSettings();
    setSettings(s);
    if (!s) return;
    const ref = addDays(Date.now(), off * 7);
    const [week, prev] = await Promise.all([listMealsByWeek(ref), listMealsByWeek(addDays(ref, -7))]);
    setReport(buildWeeklyReport(week, prev, s, ref));
    // Latest answer for this week wins, so the user can change their mind.
    const wk = dayKey(startOfWeek(ref));
    const answers = (await listAllEvents()).filter((e) => e.name === "decision_changed" && e.data?.week === wk);
    const last = answers[answers.length - 1];
    setChanged(last ? last.data?.changed === true : null);
  }, []);

  useEffect(() => {
    // Async IndexedDB load; state is set after await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShare(null);
    void load(offset).then(() => logEvent("page_open", { page: "weekly", offset }));
  }, [load, offset]);

  if (settings === undefined) return <PageSkeleton />;
  if (settings === null) return <p className="card-quiet mt-6 p-5 text-center text-sm text-ink-500">先在今日页完成设置。</p>;
  if (!report) return <PageSkeleton />;

  const pctSpent = report.budget > 0 ? Math.min(100, (100 * report.spend) / report.budget) : 0;
  const over = report.spend > report.budget;
  const cur = currencyOf(settings.currency);
  const money = (n: number) => fmtMoney(n, cur);

  function answer(v: boolean) {
    if (!report) return;
    setChanged(v);
    void logEvent("decision_changed", { week: dayKey(report.weekStart), changed: v, offset, days_recorded: report.daysRecorded });
  }

  async function makeImage() {
    if (!report) return;
    setBusy(true);
    try {
      const blob = await renderWeeklyShareImage(report, settings!.protein_target_g, cur);
      setShare({ url: URL.createObjectURL(blob), blob });
      void logEvent("export", { kind: "share_image", offset });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "生成失败");
      setTimeout(() => setMsg(null), 1500);
    } finally {
      setBusy(false);
    }
  }

  async function shareImage() {
    if (!share) return;
    const file = new File([share.blob], `protein-wallet-${fmtDate(report!.weekStart).replace("/", "-")}.png`, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: "蛋白钱包周报" });
        return;
      } catch {
        /* user cancelled or share failed: fall back to download */
      }
    }
    const a = document.createElement("a");
    a.href = share.url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // Bars share one scale: the tallest of the target and the week's best day, with headroom.
  const target = settings.protein_target_g;
  const scale = Math.max(target, ...report.days.map((d) => d.proteinMid ?? 0)) * 1.12 || 1;
  const maxCpg = Math.max(...report.ranking.map((r) => r.cpg), 1);

  return (
    <>
    <div className="stagger space-y-5 py-2">
      <PageHeader
        label="周报"
        title={`${fmtDate(report.weekStart)} – ${fmtDate(addDays(report.weekEnd, -1))}`}
        titleTestId="week-range"
        right={
          <div className="glass flex items-center rounded-full p-1">
            <button onClick={() => setOffset((o) => o - 1)} className="press flex h-8 w-8 items-center justify-center rounded-full text-ink-700 active:bg-ink-900/5" aria-label="上一周">
              <IconChevronLeft className="h-[18px] w-[18px]" />
            </button>
            <button
              onClick={() => setOffset((o) => Math.min(0, o + 1))}
              disabled={offset === 0}
              className="press flex h-8 w-8 items-center justify-center rounded-full text-ink-700 active:bg-ink-900/5 disabled:opacity-25"
              aria-label="下一周"
            >
              <IconChevron className="h-[18px] w-[18px]" />
            </button>
          </div>
        }
      />

      {/* 1. spend vs budget */}
      <Wallet key={`spend-${offset}`} className="p-5" data-testid="mod-spend">
        <p className="text-[11px] tracking-[0.14em] text-brand-900/60">本周花销 vs 预算</p>
        <p className="num mt-2 text-[2.6rem] font-semibold leading-none tracking-tight">
          <CountUp value={report.spend} format={money} />
          <span className="ml-2 text-base font-normal tracking-normal text-brand-900/60">/ {money(report.budget)}</span>
        </p>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-brand-900/10">
          <div
            className={`h-full rounded-full ${over ? "bg-warn-500" : "bg-gradient-to-r from-brand-400 to-brand-600"}`}
            style={{ width: `${pctSpent}%`, transition: "width .9s cubic-bezier(0.16, 1, 0.3, 1)" }}
          />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="wallet-pane px-3 py-2.5">
            <p className="text-[11px] text-brand-900/60">{over ? "超出" : "还剩"}</p>
            <p className={`num mt-0.5 text-lg font-semibold ${over ? "text-warn-700" : ""}`}>{money(Math.abs(report.budget - report.spend))}</p>
          </div>
          <div className="wallet-pane px-3 py-2.5">
            <p className="text-[11px] text-brand-900/60">每克蛋白平均</p>
            <p className="num mt-0.5 text-lg font-semibold">
              {report.avgCpg != null ? report.avgCpg.toFixed(1) : "—"}
              <span className="ml-1 text-xs font-normal tracking-normal text-brand-900/60">{CURRENCIES[cur].minor}</span>
            </p>
          </div>
        </div>
        {/* The same sentence as before the redesign, for screen readers and for anything that reads this card as text. */}
        <p className="sr-only">
          {over ? `超出 ${money(report.spend - report.budget)}` : `还剩 ${money(report.budget - report.spend)}`}
          {report.avgCpg != null && ` · 每克蛋白平均 ${report.avgCpg.toFixed(1)}${CURRENCIES[cur].minor}`}
        </p>
      </Wallet>

      {/* 2. protein days */}
      <section className="card p-4" data-testid="mod-protein">
        <p className="label-xs">蛋白质达标天数 · 目标 {target} g/天</p>
        <p className="num mt-1.5 text-[2rem] font-semibold leading-none tracking-tight">
          {report.daysMet}
          <span className="ml-1.5 text-sm font-normal tracking-normal text-ink-500">天达标 / {report.daysRecorded} 天有记录</span>
        </p>
        <div className="relative mt-3 grid h-36 grid-cols-7 gap-2 pt-5">
          {/* the target, as a line the bars either reach or do not */}
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink-300" style={{ bottom: `calc(1.5rem + ${target / scale} * (100% - 2.75rem))` }} aria-hidden />
          {report.days.map((d, i) => {
            const none = d.proteinMid == null;
            const h = none ? 0 : Math.max(0.04, (d.proteinMid ?? 0) / scale);
            return (
              <div key={d.key} className="flex h-full flex-col items-center">
                <div className="relative w-full flex-1">
                  <div className="absolute inset-x-0 bottom-0" style={{ height: none ? "3px" : `${h * 100}%` }}>
                    <span className={`num absolute inset-x-0 bottom-full mb-1 text-center text-[11px] font-semibold leading-4 ${none ? "text-ink-300" : d.met ? "text-ink-900" : "text-ink-500"}`}>
                      {none ? "–" : Math.round(d.proteinMid ?? 0)}
                    </span>
                    <div
                      className={`h-full w-full origin-bottom rounded-lg ${none ? "bg-ink-100" : d.met ? "bg-brand-600" : "bg-ink-300"}`}
                      style={{ animation: `grow .7s cubic-bezier(0.16, 1, 0.3, 1) ${0.15 + i * 0.04}s both` }}
                    />
                  </div>
                </div>
                <span className="mt-2 h-4 text-[11px] leading-4 text-ink-500">{d.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. cents-per-gram ranking */}
      <section className="card p-4" data-testid="mod-rank">
        <p className="label-xs">蛋白质单价排行榜 · {cpgUnit(cur)},越低越划算</p>
        {report.ranking.length === 0 ? (
          <p className="mt-2 text-sm text-ink-500">本周还没有带金额和蛋白质的记录。</p>
        ) : (
          <ol className="mt-1">
            {report.ranking.map((r, i) => (
              <li key={`${r.merchant}|${r.name}`} className="border-t border-ink-100 py-3 first:border-t-0" data-testid="rank-row">
                <div className="flex items-center gap-3">
                  <span
                    className={`num flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      i === 0 ? "bg-brand-600 text-white" : "text-ink-500 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.12)]"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{r.name}</p>
                    <p className="num mt-0.5 truncate text-xs text-ink-500">
                      {r.merchant ?? "无商家"} · {r.times} 次 · {money(r.amount)} / 约 {Math.round(r.proteinMid)} g
                    </p>
                  </div>
                  <span className="num text-[17px] font-semibold">
                    {r.cpg.toFixed(1)}
                    <span className="ml-0.5 text-[11px] font-normal tracking-normal text-ink-400">{cpgUnit(cur)}</span>
                  </span>
                </div>
                {/* shorter = cheaper */}
                <div className="ml-10 mt-2 h-[3px] overflow-hidden rounded-full bg-ink-100" aria-hidden>
                  <div className={`h-full rounded-full ${i === 0 ? "bg-brand-600" : "bg-ink-300"}`} style={{ width: `${Math.max(4, (100 * r.cpg) / maxCpg)}%` }} />
                </div>
              </li>
            ))}
          </ol>
        )}
        {report.supplement && (
          <div className="mt-2 flex items-center gap-3 rounded-2xl bg-ink-50 px-3 py-3 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.05)]" data-testid="supplement-row">
            <span className="shrink-0 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-ink-600 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.08)]">补剂</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{report.supplement.name}</p>
              <p className="num mt-0.5 text-xs text-ink-500">
                {report.supplement.times} 次 · {report.supplement.amount > 0 ? `${money(report.supplement.amount)} / ` : ""}约 {Math.round(report.supplement.proteinMid)} g · 单列,不参与排名
              </p>
            </div>
            <span className="num text-[17px] font-semibold">
              {report.supplement.cpg != null ? report.supplement.cpg.toFixed(1) : "—"}
              <span className="ml-0.5 text-[11px] font-normal tracking-normal text-ink-400">{cpgUnit(cur)}</span>
            </span>
          </div>
        )}
      </section>

      {/* 4. vs last week */}
      <section className="card p-4" data-testid="mod-delta">
        <p className="label-xs">与上周相比</p>
        <p className="num mt-1.5 text-[15px] leading-relaxed">{report.delta}</p>
      </section>

      {/* 5. did the numbers change a decision? One tap, no judgement either way. */}
      {report.daysRecorded > 0 && (
        <section className="card p-4" data-testid="mod-decision">
          <p className="label-xs">一个问题</p>
          <p className="mt-1.5 text-[15px] leading-relaxed">这周有没有因为看到这些数字,换过一次吃的地方或点的东西?</p>
          <div className="mt-3 flex gap-2.5">
            {([true, false] as const).map((v) => (
              <button
                key={String(v)}
                onClick={() => answer(v)}
                aria-pressed={changed === v}
                className={`press flex-1 rounded-2xl py-3 text-sm ${
                  changed === v ? "bg-brand-600 font-semibold text-white shadow-[0_10px_18px_-12px_rgb(19_92_68/0.7)]" : "bg-ink-50 text-ink-600 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.07)]"
                }`}
              >
                {v ? "换过" : "没换过"}
              </button>
            ))}
          </div>
          {changed != null && <p className="rise mt-2.5 text-xs text-ink-500">已记下,可以再点改。</p>}
        </section>
      )}

      {/* 6. share */}
      <section className="card p-4" data-testid="mod-share">
        <p className="label-xs">分享</p>
        {share ? (
          <div className="rise mt-2.5 space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={share.url} alt="周报分享图" className="w-full rounded-2xl shadow-[0_0_0_1px_rgb(19_21_19/0.08)]" data-testid="share-preview" />
            <div className="flex gap-2.5">
              <button onClick={makeImage} className="btn-secondary flex-1 py-3 text-sm">重新生成</button>
              <button onClick={shareImage} className="btn-primary flex-[2] py-3 text-sm">分享 / 保存图片</button>
            </div>
          </div>
        ) : (
          <button onClick={makeImage} disabled={busy} className="btn-primary mt-2.5 w-full py-3.5" data-testid="share-button">
            {!busy && <IconShare className="h-[18px] w-[18px]" />}
            {busy ? "生成中…" : "生成周报分享图"}
          </button>
        )}
      </section>
    </div>
      <Toast message={msg} />
    </>
  );
}
