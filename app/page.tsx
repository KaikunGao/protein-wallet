"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import ConfidenceBadge from "@/components/ConfidenceBadge";
import Gauge from "@/components/Gauge";
import MealEditor from "@/components/MealEditor";
import Onboarding from "@/components/Onboarding";
import Wallet from "@/components/Wallet";
import CountUp from "@/components/ui/CountUp";
import PageHeader from "@/components/ui/PageHeader";
import PageSkeleton from "@/components/ui/Skeleton";
import Toast from "@/components/ui/Toast";
import { IconCamera, IconChevron, IconMenu, IconMoon, IconPlus, Mark } from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/useConfirm";
import { addMeal, deleteDemoMeals, deleteMeal, deleteSettings, getSettings, listMealsByDay, listMealsByWeek, listMealsSince, listMenus, logEvent, newId, saveMenu, saveSettings, updateMeal } from "@/lib/db";
import { adviceSentence, centsPerGram, cpgUnit, fmtMoney, mid, proteinDeficit, proteinRange, spend } from "@/lib/derive";
import { buildFeedback, feedbackLine } from "@/lib/feedback";
import { currencyOf } from "@/lib/money";
import { fmtTime } from "@/lib/dates";
import { mealFromDish } from "@/lib/menu-rank";
import { NEXT_MEAL_MAX, buildNextMeal, overspendHead, overspendLine, todayBudget, type NextMeal, type NextOption, type TodayBudget } from "@/lib/next-meal";
import { DEMO_ORDER_COUNT } from "@/lib/demo";
import { demoActive, demoDismissed, demoRequested, enterDemo, exitDemo } from "@/lib/demo-mode";
import { starterMenu } from "@/lib/starter";
import { isSupplement, presetMeal, scoopPrice } from "@/lib/supplement";
import { haptic } from "@/lib/ui";
import type { Meal, Settings, WheyPreset } from "@/lib/types";

// 常吃清单 (PRD 2026-11-04 记录成本方案 #2): the 5 meals the user logs most often in the
// last 30 days, one tap each. Meals already logged today are left out so a tap is never
// an accidental duplicate; the list also doubles as the history the 即时回报 draws from.
const RECENT_DAYS = 30;
const RECENT_MAX = 5;

interface Frequent { meal: Meal; times: number }

/** Most-repeated meals (ties broken by recency); grocery rows and today's meals excluded. */
function frequentMeals(meals: Meal[], today: Meal[], hasPreset: boolean): Frequent[] {
  const todayKeys = new Set(today.map((m) => keyOf(m)));
  const groups = new Map<string, Frequent>();
  for (const m of meals) {
    if (m.kind !== "meal") continue;
    if (hasPreset && isSupplement(m)) continue; // the preset chip already covers the powder
    const k = keyOf(m);
    if (todayKeys.has(k)) continue;
    const g = groups.get(k);
    if (!g) groups.set(k, { meal: m, times: 1 });
    else {
      g.times += 1;
      if (m.ts > g.meal.ts) g.meal = m;
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.times - a.times || b.meal.ts - a.meal.ts)
    .slice(0, RECENT_MAX);
}
/** New record with the same nutrition/amount as `m`, stamped now. Kept outside the component for the purity lint. */
function cloneForRepeat(m: Meal): Meal {
  return { ...m, id: newId(), ts: Date.now(), input_type: "repeat", user_corrected: false };
}
/** A record for a list row: re-log the user's own latest record, or take the numbers from the saved menu. */
function recordFromOption(o: NextOption): Meal | null {
  if (o.meal) return cloneForRepeat(o.meal);
  if (o.dish) return mealFromDish(o.dish, o.venue, newId(), Date.now(), o.menuId);
  return null;
}
/** One scoop of the user's powder, stamped now. Outside the component for the purity lint. */
function makeScoop(w: WheyPreset): Meal {
  return presetMeal(w, newId(), Date.now());
}
function keyOf(m: Meal) {
  return `${(m.merchant ?? "").toLowerCase().trim()}|${m.meal_name.toLowerCase().trim()}`;
}

export default function Home() {
  const [settings, setSettings] = useState<Settings | null | undefined>(undefined);
  const [today, setToday] = useState<Meal[]>([]);
  const [week, setWeek] = useState<Meal[]>([]);
  const [recent, setRecent] = useState<Frequent[]>([]);
  const [next, setNext] = useState<NextMeal | null>(null); // 下一顿 / 每日清单 (PRD F0-1)
  const [dayBudget, setDayBudget] = useState<TodayBudget | null>(null); // 今天预算 and the 花超提醒
  const [venues, setVenues] = useState(0); // how many menus are saved as places
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<Meal | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirm, confirmNode] = useConfirm();

  const load = useCallback(async () => {
    const since = Date.now() - RECENT_DAYS * 86400e3;
    const [s0, t, w, r, m0] = await Promise.all([getSettings(), listMealsByDay(), listMealsByWeek(), listMealsSince(since), listMenus()]);
    // 示例模式: someone with no data of their own (an interviewer opening the link) lands on
    // the example instead of two empty questions. /?demo=1 asks for it explicitly. The
    // example lives in its own database, so entering it reloads the page.
    if (!demoActive() && (demoRequested() || (!s0 && !demoDismissed()))) {
      void logEvent("demo_start", { via: demoRequested() ? "link" : "first_visit" });
      if (await enterDemo()) return;
    }
    let s = s0;
    let menus = m0;
    // 内置起步清单: added once, so the list is not empty before the first scan. It is an
    // ordinary saved place afterwards; if the user deletes it, the flag keeps it gone.
    if (s && !s.starter_seeded) {
      await saveMenu(starterMenu(Date.now()));
      s = { ...s, starter_seeded: true };
      await saveSettings(s);
      menus = await listMenus();
    }
    setSettings(s);
    setToday(t);
    setWeek(w);
    setRecent(frequentMeals(r, t, !!s?.whey));
    setNext(s ? buildNextMeal(r, w, t, s, Date.now(), menus) : null);
    setDayBudget(s ? todayBudget(w, s, Date.now()) : null);
    setVenues(menus.filter((m) => !m.starter).length);
  }, []);

  useEffect(() => {
    // IndexedDB reads are async; state is set after await, not synchronously in the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load().then(() => logEvent("page_open", { page: "today" }));
  }, [load]);

  function flash(msg: string, ms = 1600) {
    setToast(msg);
    setTimeout(() => setToast(null), ms);
  }

  function repeat(m: Meal) {
    void logEvent("record_repeated", { source: m.source, merchant: m.merchant });
    return quickAdd(cloneForRepeat(m), "repeat");
  }

  /** 蛋白粉一键预设: one tap logs a scoop from the label numbers in settings. */
  function scoop() {
    if (!settings?.whey) return;
    return quickAdd(makeScoop(settings.whey), "preset");
  }

  /** 下一顿卡片: a tap on a ranked row re-logs that dish. `rank_picked` is the decision-line metric. */
  function pick(o: NextOption, position: number) {
    const copy = recordFromOption(o);
    if (!copy) return;
    void logEvent("rank_picked", { where: "next_meal", from: o.origin, position, cpg: Math.round(o.cpg * 10) / 10, over: o.over });
    return quickAdd(copy, "next");
  }

  async function quickAdd(copy: Meal, kind: "repeat" | "preset" | "next") {
    const m = copy;
    haptic();
    await addMeal(copy);
    void logEvent("record_saved", { input_type: kind, n: 1, corrected: false, duration_ms: 0 });
    // 即时回报 in toast form: the gap and this meal's rank, right where the tap happened.
    // 花超提醒 rides along when this record took today past its budget.
    let line = "";
    let over: string | null = null;
    if (settings) {
      const [t, w, r] = await Promise.all([listMealsByDay(), listMealsByWeek(), listMealsSince(copy.ts - RECENT_DAYS * 86400e3)]);
      const f = buildFeedback([copy], w, t, r, settings);
      const b = todayBudget(w, settings, copy.ts);
      if ((copy.amount_usd ?? 0) > 0) over = overspendHead(b, currencyOf(settings.currency));
      line = ` · ${feedbackLine(f)}${over ? ` · ${over}` : ""}`;
      void logEvent("feedback_shown", { where: kind, rank: f.rank?.rank ?? null, deficit: Math.round(f.deficit), over_today: b.over });
    }
    flash(`已记「${m.meal_name}」${line}`, over ? 4200 : 2800);
    await load();
  }

  /** Old-style example (written into the real database by the 2026-11-04 build): clear it. */
  async function clearDemo() {
    if (!(await confirm({ title: "清空示例数据,换成你自己的?", body: "你自己记的不会被删。", confirmLabel: "清空" }))) return;
    const removed = await deleteDemoMeals();
    await deleteSettings();
    void logEvent("demo_clear", { removed });
    await load();
  }

  async function saveEdit(m: Meal) {
    await updateMeal(m);
    void logEvent("meal_edited", { input_type: m.input_type, source: m.source });
    setEditing(null);
    flash("已修改");
    await load();
  }

  async function remove(m: Meal) {
    if (!(await confirm({ title: `删除「${m.meal_name}」?`, confirmLabel: "删除", danger: true }))) return;
    await deleteMeal(m.id);
    void logEvent("meal_deleted", { input_type: m.input_type });
    setEditing(null);
    await load();
  }

  if (settings === undefined) return <PageSkeleton />;
  if (settings === null) return <Onboarding onDone={(s) => { setSettings(s); void load(); }} onDemo={() => void enterDemo()} />;

  const cur = currencyOf(settings.currency);
  const eaten = proteinRange(today);
  const eatenMid = mid(eaten.low, eaten.high);
  const deficit = proteinDeficit(today, settings);
  const target = settings.protein_target_g;
  const pct = target > 0 ? Math.min(1, eatenMid / target) : 0;
  const weekSpent = spend(week);
  const budget = settings.weekly_budget_usd;
  const budgetLeft = budget - weekSpent;
  // Today's budget is set in load(); the fallback only covers the first paint after onboarding.
  const tb: TodayBudget = dayBudget ?? { base: budget / 7, allowance: budget / 7, spent: 0, left: budget / 7, over: 0, daysAfter: 0, next: null, cut: 0 };
  const dayPct = tb.allowance > 0 ? Math.min(1, tb.spent / tb.allowance) : tb.spent > 0 ? 1 : 0;
  const overLine = overspendLine(tb, cur);
  const money = (n: number) => fmtMoney(n, cur);

  const whey = settings.whey;
  const scoopsToday = today.filter(isSupplement).length;
  const perScoop = whey ? scoopPrice(whey) : null;

  return (
    <>
    <div className="stagger space-y-5 py-2">
      <PageHeader
        label="今日"
        title={todayLabel()}
        right={
          <span className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-ink-500">
            <Mark className="h-4 w-4 text-brand-600" />
            蛋白钱包
          </span>
        }
      />

      {settings.demo && (
        <section className="card-quiet flex items-center gap-3 border border-dashed border-ink-300 p-3.5" data-testid="demo-banner">
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-ink-500">
            <b className="font-semibold text-ink-900">这是示例,不是你的数据。</b>
            {DEMO_ORDER_COUNT} 张真实外卖订单截图,由应用自己解析,钱按实付分摊;日期是为演示排的。随便点,不会影响任何人。
          </p>
          <button
            onClick={() => (demoActive() ? exitDemo() : void clearDemo())}
            className="btn-primary shrink-0 px-3.5 py-2 text-xs"
            data-testid="demo-exit"
          >
            开始用自己的
          </button>
        </section>
      )}

      {/* Hero: one dial for both questions. Outer arc = protein, inner arc = today's money. Text on the card is brand-900. */}
      <Wallet className="px-4 pb-4 pt-4" data-testid="hero">
        <div className="flex items-center justify-between px-1 text-[11px] tracking-[0.14em] text-brand-900/60">
          <span>蛋白质 · 今天</span>
          <span className="flex items-center gap-3">
            <i className="inline-flex items-center gap-1.5 not-italic"><b className="h-1.5 w-3 rounded-full bg-brand-500" />蛋白</i>
            <i className="inline-flex items-center gap-1.5 not-italic"><b className={`h-[3px] w-3 rounded-full ${tb.over > 0 ? "bg-warn-500" : "bg-brand-900/55"}`} />预算</i>
          </span>
        </div>

        <div className="mt-3" data-testid="protein-card">
          <Gauge value={pct} inner={dayPct} innerWarn={tb.over > 0}>
            <span className="num text-[3.4rem] font-semibold leading-none tracking-tight">
              <CountUp value={Math.round(eatenMid)} />
            </span>
            <span className="num mt-1.5 text-xs text-brand-900/60">/ {target} g</span>
          </Gauge>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="wallet-pane px-3 py-3 text-center">
            <p className="text-[11px] tracking-wide text-brand-900/60">蛋白质</p>
            <p className="num mt-1 text-[1.15rem] font-semibold leading-tight">
              {deficit > 0 ? <>还差 <CountUp value={Math.round(deficit)} /> g</> : <>已到目标 +{Math.round(-deficit)} g</>}
            </p>
            <p className="num mt-1 text-[11px] text-brand-900/60">
              已吃 {Math.round(eaten.low)}–{Math.round(eaten.high)} g
            </p>
          </div>
          <div className="wallet-pane px-3 py-3 text-center" data-testid="budget-card">
            <p className="text-[11px] tracking-wide text-brand-900/60">今天预算</p>
            <p className={`num mt-1 text-[1.15rem] font-semibold leading-tight ${tb.over > 0 ? "text-warn-700" : ""}`} data-testid="budget-today">
              {tb.over > 0 ? `花超 ${money(tb.over)}` : <>还剩 <CountUp value={tb.left} format={money} /></>}
            </p>
            <p className="num mt-1 text-[11px] text-brand-900/60">
              {money(tb.spent)} / {money(tb.allowance)}
            </p>
          </div>
        </div>

        <p className="num mt-3 text-center text-[11px] text-brand-900/60" data-testid="budget-week">
          每天 {money(tb.base)} · 本周 {money(weekSpent)} / {money(budget)}
          {budgetLeft < 0 ? ` · 超出 ${money(-budgetLeft)}` : ""}
        </p>
        {tb.allowance < tb.base && (
          <p className="num mt-0.5 text-center text-[11px] text-brand-900/60" data-testid="budget-reduced">
            本周前面花超了,今天按 {money(tb.allowance)} 算
          </p>
        )}
        <p className="mt-3 border-t border-brand-900/10 px-1 pt-3 text-center text-[13px] leading-relaxed text-brand-900/80" data-testid="advice">
          {adviceSentence(deficit, tb.left, cur, overLine)}
        </p>
      </Wallet>

      {/* 下一顿: the user's own priced dishes that fit today's money, cheapest protein first. Facts only, no "should". */}
      {next && next.state !== "met" && (
        <section className="card p-4" data-testid="next-meal">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[17px] font-semibold tracking-tight text-ink-900">下一顿</h2>
            <span className="text-[11px] text-ink-400">记过的和存过的地方 · 按每块钱蛋白排</span>
          </div>
          <p className="num mt-1 text-sm text-ink-600" data-testid="next-meal-line">
            还差 {Math.round(next.deficit)} g,{tb.over > 0 ? `今天已花超 ${money(tb.over)}` : `今天还能花 ${money(next.spendable)}`}。
          </p>
          {next.state === "no_history" && (
            <p className="mt-2 text-sm leading-relaxed text-ink-500">还没有带价格的记录,也没存过菜单。把常去的窗口或外卖店拍一次,以后每天打开就有清单。</p>
          )}
          {next.state === "over_budget" && (
            <p className="mt-2 rounded-xl bg-warn-50 px-3 py-2 text-xs font-medium text-warn-700">你记过的都超过今天能花的钱。下面是每块钱蛋白最多的三样。</p>
          )}
          {next.options.length > 0 && (
            <ol className="-mx-2 mt-2">
              {(showAll ? next.options : next.options.slice(0, NEXT_MEAL_MAX)).map((o, i) => (
                <li key={o.key} className="border-t border-ink-100 first:border-t-0">
                  <button
                    onClick={() => pick(o, i + 1)}
                    className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-ink-50 active:bg-ink-100"
                    data-testid="next-meal-row"
                  >
                    <Rank n={i + 1} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{o.name}</span>
                      <span className="num mt-0.5 block text-xs leading-snug text-ink-500">
                        {o.venue ? `${o.venue} · ` : ""}约 {Math.round(o.proteinMid)} g · {money(o.amount)}
                        {o.times > 1 ? ` · 吃过 ${o.times} 次` : ""}
                        {o.origin === "starter" ? " · 参考价" : o.origin === "shared" ? " · 同学分享的菜单" : o.origin === "menu" ? " · 菜单上的,没记过" : ""}
                        {o.over ? " · 超出今天额度" : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="num block text-[17px] font-semibold leading-tight">
                        {o.cpg.toFixed(1)}
                        <span className="ml-0.5 text-[11px] font-normal tracking-normal text-ink-400">{cpgUnit(cur)}</span>
                      </span>
                      <span className="mt-0.5 block text-[11px] font-medium text-ink-500">点一下记上</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {next.options.length > NEXT_MEAL_MAX && (
            <button onClick={() => setShowAll((v) => !v)} className="press mt-1 w-full py-2 text-center text-xs font-medium text-ink-500" data-testid="next-meal-more">
              {showAll ? "收起" : `再看 ${next.options.length - NEXT_MEAL_MAX} 样`}
            </button>
          )}
          <Link href="/log?mode=menu" className="mt-2 flex items-center gap-2.5 rounded-2xl bg-ink-50 px-3.5 py-3 text-sm font-medium text-ink-900 transition-colors hover:bg-ink-100 active:bg-ink-200" data-testid="menu-link">
            <IconCamera className="h-5 w-5 shrink-0 text-ink-500" />
            <span className="min-w-0 flex-1 truncate">{venues > 0 ? `存过 ${venues} 个地方 · 再拍一个常去的` : "拍一次常去的菜单 · 以后不用再拍"}</span>
            <IconChevron className="h-4 w-4 shrink-0 text-ink-300" />
          </Link>
        </section>
      )}

      {(recent.length > 0 || whey) && (
        <section className="space-y-2.5" data-testid="repeat">
          <h2 className="label-xs px-1">常吃 · 点一下就记上</h2>
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-3">
            {whey && (
              <button
                onClick={scoop}
                className="card press flex w-[46%] min-w-[9.5rem] shrink-0 snap-start flex-col items-start gap-1 p-3.5 text-left ring-1 ring-brand-600/70"
                data-testid="whey-chip"
              >
                <span className="line-clamp-1 text-sm font-semibold">{whey.name || "蛋白粉"} 1 勺</span>
                <span className="num text-[11px] leading-snug text-ink-500">
                  标签 · 蛋白 {whey.protein_g} g{perScoop != null ? ` · ${money(perScoop)}` : ""}
                </span>
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-1 text-[11px] font-medium text-white">
                  <IconPlus className="h-3 w-3" />记一勺{scoopsToday > 0 ? ` · 今天 ${scoopsToday} 勺` : ""}
                </span>
              </button>
            )}
            {recent.map(({ meal: m, times }) => (
              <button
                key={m.id}
                onClick={() => repeat(m)}
                className="card press flex w-[46%] min-w-[9.5rem] shrink-0 snap-start flex-col items-start gap-1 p-3.5 text-left"
                data-testid="frequent-chip"
              >
                <span className="line-clamp-1 text-sm font-semibold">{m.meal_name}</span>
                <span className="num line-clamp-2 text-[11px] leading-snug text-ink-500">
                  {m.merchant ? `${m.merchant} · ` : ""}蛋白 {m.protein_low_g}–{m.protein_high_g} g
                  {m.amount_usd != null ? ` · ${money(m.amount_usd)}` : ""}
                </span>
                <span className="mt-auto inline-flex items-center gap-1 rounded-full bg-ink-50 px-2.5 py-1 text-[11px] font-medium text-ink-700 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.06)]">
                  <IconPlus className="h-3 w-3" />再来一份{times > 1 ? ` · 吃过 ${times} 次` : ""}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <nav className="grid grid-cols-3 gap-2.5" aria-label="记录">
        <Link href="/log" className="btn-primary flex-col items-start gap-0 rounded-[1.35rem] p-3.5 text-left" data-testid="log-link">
          <IconCamera className="h-6 w-6" />
          <span className="mt-3 block text-[15px] font-semibold">记一餐</span>
          <span className="mt-0.5 block text-[11px] font-normal text-white/60">拍一张 · 说一句</span>
        </Link>
        <Link href="/log?mode=menu" className="card press flex flex-col items-start p-3.5 text-left" data-testid="menu-link-main">
          <IconMenu className="h-6 w-6 text-ink-700" />
          <span className="mt-3 block text-[15px] font-semibold">{venues > 0 ? "常去的地方" : "拍菜单"}</span>
          <span className="mt-0.5 block text-[11px] text-ink-500">{venues > 0 ? "菜单" : "拍一次就存下"}</span>
        </Link>
        <Link href="/log?mode=day" className="card press flex flex-col items-start p-3.5 text-left" data-testid="day-link">
          <IconMoon className="h-6 w-6 text-ink-700" />
          <span className="mt-3 block text-[15px] font-semibold">日结</span>
          <span className="mt-0.5 block text-[11px] text-ink-500">一句话记一天</span>
        </Link>
      </nav>

      <section className="space-y-2.5">
        <h2 className="label-xs px-1">今天记录({today.length})</h2>
        {today.length === 0 ? (
          <p className="card-quiet border border-dashed border-ink-200 p-5 text-center text-sm text-ink-500">还没有记录。拍一张、说一句或写一句就行。</p>
        ) : (
          <div className="card divide-y divide-ink-100 overflow-hidden">
            {[...today].reverse().map((m) => {
              const cpg = centsPerGram(m);
              return (
                <button
                  key={m.id}
                  onClick={() => setEditing(m)}
                  className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-ink-50 active:bg-ink-100"
                  data-testid="meal-row"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-[15px] font-semibold">{m.meal_name}</p>
                    <p className="num shrink-0 text-[15px] font-semibold">{m.amount_usd != null ? money(m.amount_usd) : "—"}</p>
                  </div>
                  <p className="num mt-0.5 text-xs text-ink-500">
                    {fmtTime(m.ts)}
                    {m.merchant ? ` · ${m.merchant}` : ""}
                    {m.user_corrected ? " · 已修正" : ""}
                    {m.input_type === "repeat" ? " · 再来一份" : ""}
                    {m.input_type === "preset" ? " · 预设" : ""}
                  </p>
                  {m.kind === "meal" ? (
                    <div className="num mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px]">
                      <span className="font-medium">蛋白 {m.protein_low_g}–{m.protein_high_g} g</span>
                      <span className="text-ink-200">·</span>
                      <span className="text-ink-500">{m.kcal_low}–{m.kcal_high} kcal</span>
                      {cpg != null && (
                        <>
                          <span className="text-ink-200">·</span>
                          <span className="text-ink-500">{cpg.toFixed(1)}{cpgUnit(cur)}</span>
                        </>
                      )}
                      <ConfidenceBadge confidence={m.confidence} source={m.source} />
                    </div>
                  ) : (
                    <p className="mt-2 text-[13px] text-ink-500">买菜 · {m.ingredients?.length ?? 0} 种食材,只计入花销</p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

    </div>
      {/* Overlays sit outside the staggered column so its entrance animation never touches them. */}
      {editing && (
        <MealEditor meal={editing} currency={cur} onSave={saveEdit} onDelete={remove} onClose={() => setEditing(null)} />
      )}
      {confirmNode}
      <Toast message={toast} testId="toast" />
    </>
  );
}

/** Position in a list sorted by 分/g. Only the first is filled. */
function Rank({ n }: { n: number }) {
  return (
    <span
      className={`num flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
        n === 1 ? "bg-brand-600 text-white" : "text-ink-500 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.12)]"
      }`}
    >
      {n}
    </span>
  );
}

function todayLabel(): string {
  const d = new Date();
  const w = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
  return `${d.getMonth() + 1}月${d.getDate()}日 周${w}`;
}
