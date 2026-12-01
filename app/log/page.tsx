"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmCard from "@/components/ConfirmCard";
import FeedbackCard from "@/components/FeedbackCard";
import MenuRanking from "@/components/MenuRanking";
import VoiceButton from "@/components/VoiceButton";
import PageHeader from "@/components/ui/PageHeader";
import Segmented from "@/components/ui/Segmented";
import Toast from "@/components/ui/Toast";
import { IconCamera, IconCart, IconChevron, IconImage, IconPlate, IconReceipt, IconShare } from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/useConfirm";
import { fmtDate, fmtTime } from "@/lib/dates";
import { addMeal, deleteMenu, getSettings, listMealsByDay, listMealsByWeek, listMealsSince, listMenus, logEvent, newId, saveMenu } from "@/lib/db";
import type { EstimateResponse } from "@/lib/estimate/schema";
import { proteinDeficit } from "@/lib/derive";
import { buildFeedback, type Feedback } from "@/lib/feedback";
import { compressImage } from "@/lib/image";
import { toEstimateItem, upsertMenu, type MenuResponse, type MenuSort, type RankedDish, type SavedMenu } from "@/lib/menu-rank";
import { decodeMenus, encodeMenus, payloadFromHash, shareUrl, type IncomingMenu } from "@/lib/menu-share";
import { currencyOf } from "@/lib/money";
import { overspendLine, todayBudget } from "@/lib/next-meal";
import type { InputType, Meal, Settings } from "@/lib/types";
import { scrollAppTop } from "@/lib/ui";

type Phase =
  | { kind: "input" }
  | { kind: "loading"; inputType: InputType; preview?: string }
  | { kind: "confirm"; inputType: InputType; result: Extract<EstimateResponse, { ok: true }> }
  | { kind: "error"; inputType: InputType; message: string; retryable: boolean }
  | { kind: "saved"; feedback: Feedback; overspend: string | null } // overspend = the 花超提醒, when this save took today past its budget
  | { kind: "ranked"; ranking: Ranking }
  | { kind: "incoming"; menus: IncomingMenu[] }; // places from a share link, waiting for the user's OK

// A menu (kept as a place) plus today's context, held so "取消" on the confirm card returns to the list.
interface Ranking {
  venue: SavedMenu;
  spendable: number | null;
  deficit: number | null;
  over: number | null; // how far today is already past its budget
}

// 记一餐 = one meal now (photo / receipt / sentence). 日结 = one sentence for the whole day,
// split into one record per 顿 (PRD 2026-11-04 记录成本方案 #1). 拍菜单 = before eating:
// a menu is parsed and ranked by 分/g, and picking a dish records it (PRD F0-2).
type Mode = "meal" | "day" | "menu";
const MODE_LABEL: Record<Mode, string> = { meal: "记一餐", day: "日结", menu: "拍菜单" };
const MODE_TITLE: Record<Mode, string> = { meal: "记一餐", day: "日结", menu: "拍菜单" };
// Menu boards are text-heavy: keep more pixels than for a plate photo.
const MENU_IMAGE_PX = 1568;
// Wall-clock reads live outside the component: the purity lint treats any Date.now()
// reachable from a handler that is wired up during render as a render-time call.
const nowMs = () => Date.now();
const HISTORY_DAYS = 30;

type PhotoType = Exclude<InputType, "text">;

const PHOTO_BUTTONS: { type: PhotoType; label: string; hint: string; icon: React.ReactNode }[] = [
  { type: "receipt", label: "拍小票", hint: "记账 + 记餐一步到位", icon: <IconReceipt className="h-7 w-7" /> },
  { type: "photo", label: "拍餐盘", hint: "食堂、外卖、自己做", icon: <IconPlate className="h-7 w-7" /> },
  { type: "grocery", label: "买菜小票", hint: "只记花销", icon: <IconCart className="h-7 w-7" /> },
];

export default function LogPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "input" });
  const [text, setText] = useState("");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [mode, setMode] = useState<Mode>("meal");
  const [menus, setMenus] = useState<SavedMenu[]>([]); // saved places (每日清单)
  const [toast, setToast] = useState<string | null>(null);
  const startTs = useRef(0); // set in useEffect: nowMs() must not run during prerender
  const voiceBase = useRef(""); // text already in the box when a voice session starts
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rankingRef = useRef<Ranking | null>(null); // last parsed menu, to come back to from the confirm card
  const [confirm, confirmNode] = useConfirm();

  // Each step replaces the one before it, so start every step from the top of the page.
  useEffect(() => {
    scrollAppTop();
  }, [phase.kind]);

  useEffect(() => {
    startTs.current = nowMs();
    // /log?mode=day comes from the home page's 日结 link; read it here so the page stays static.
    const q = new URLSearchParams(window.location.search).get("mode");
    const initial: Mode = q === "day" || q === "menu" ? q : "meal";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initial !== "meal") setMode(initial);
    void logEvent("record_start", { mode: initial });
    getSettings().then(setSettings);
    listMenus().then(setMenus);
    // 菜单分享链接: /log?mode=menu#m=… carries someone else's saved places. Nothing is stored
    // until the user says so; the hash is dropped so a reload does not ask again.
    const readShare = () => {
      const shared = payloadFromHash(window.location.hash);
      if (!shared) return;
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      void decodeMenus(shared).then((incoming) => {
        setMode("menu");
        if (incoming) setPhase({ kind: "incoming", menus: incoming });
        else setPhase({ kind: "error", inputType: "text", message: "这个分享链接打不开:内容不完整,或者版本不对。让对方重新发一次。", retryable: false });
      });
    };
    readShare();
    // A link pasted into a tab that already shows this page only changes the hash: no reload, so listen for it.
    window.addEventListener("hashchange", readShare);
    return () => window.removeEventListener("hashchange", readShare);
  }, []);

  const currency = currencyOf(settings?.currency);

  async function runEstimate(body: { type: InputType; content: string }, preview?: string) {
    setPhase({ kind: "loading", inputType: body.type, preview });
    // dining_hall is not sent: the 国内 食堂菜品库 does not exist yet (PRD 国内版 step 4).
    const payload = { ...body, currency, ...(body.type === "text" && mode === "day" ? { batch: true } : {}) };
    try {
      const res = await fetch("/api/estimate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as EstimateResponse;
      if (!data.ok) {
        void logEvent("record_failed", { input_type: body.type, error: data.error });
        setPhase({ kind: "error", inputType: body.type, message: data.error, retryable: data.retryable });
        return;
      }
      void logEvent("record_parsed", {
        input_type: body.type,
        items: data.kind === "meal" ? data.items.length : 0,
        sources: data.kind === "meal" ? data.items.map((i) => i.source) : ["grocery"],
        ms: nowMs() - startTs.current,
      });
      setPhase({ kind: "confirm", inputType: body.type, result: data });
    } catch {
      void logEvent("record_failed", { input_type: body.type, error: "network" });
      setPhase({ kind: "error", inputType: body.type, message: "网络出错,请重试", retryable: true });
    }
  }

  /** 拍菜单: parse a menu (photo or typed), then rank it on the client by 分/g. */
  async function runMenu(body: { type: "photo" | "text"; content: string }, preview?: string) {
    setPhase({ kind: "loading", inputType: "menu", preview });
    try {
      const res = await fetch("/api/menu", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as MenuResponse;
      if (!data.ok) {
        void logEvent("record_failed", { input_type: "menu", error: data.error });
        setPhase({ kind: "error", inputType: body.type === "text" ? "text" : "menu", message: data.error, retryable: data.retryable });
        return;
      }
      // Keep the menu as a place right away: menus rarely change, so this scan is the only
      // one this place needs. Scanning it again replaces its dishes.
      const now = nowMs();
      const venue = upsertMenu(await listMenus(), data.merchant ?? `菜单 ${fmtDate(now)} ${fmtTime(now)}`, data.items, newId(), now);
      await saveMenu(venue);
      setMenus(await listMenus());
      const ranking: Ranking = { venue, ...(await todayContext()) };
      rankingRef.current = ranking;
      void logEvent("menu_ranked", {
        input: body.type,
        n: data.items.length,
        priced: data.items.filter((i) => i.price != null).length,
        from_table: data.items.filter((i) => i.source === "ingredient_table").length,
        ms: nowMs() - startTs.current,
      });
      setPhase({ kind: "ranked", ranking });
    } catch {
      void logEvent("record_failed", { input_type: "menu", error: "network" });
      setPhase({ kind: "error", inputType: body.type === "text" ? "text" : "menu", message: "网络出错,请重试", retryable: true });
    }
  }

  /** Today's numbers for the "超出今天额度" flag and the summary line. */
  async function todayContext(): Promise<{ spendable: number | null; deficit: number | null; over: number | null }> {
    const s = settings ?? (await getSettings());
    const [today, week] = await Promise.all([listMealsByDay(), listMealsByWeek()]);
    const b = s ? todayBudget(week, s, nowMs()) : null;
    return {
      spendable: b ? b.left : null,
      deficit: s ? proteinDeficit(today, s) : null,
      over: b ? b.over : null,
    };
  }

  /** Open a saved place: no photo, no model call. */
  async function openSaved(venue: SavedMenu) {
    const ranking: Ranking = { venue, ...(await todayContext()) };
    rankingRef.current = ranking;
    void logEvent("menu_ranked", {
      input: "saved",
      n: venue.items.length,
      priced: venue.items.filter((i) => i.price != null).length,
      from_table: venue.items.filter((i) => i.source === "ingredient_table").length,
      ms: 0,
    });
    setPhase({ kind: "ranked", ranking });
  }

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  /** Make a link that carries these places; the receiver imports them without scanning. */
  async function sharePlaces(places: SavedMenu[]) {
    const own = places.filter((m) => !m.starter); // everyone already has the starter list
    if (own.length === 0) return;
    const url = shareUrl(window.location.origin, await encodeMenus(own));
    const title = own.length === 1 ? `「${own[0].name}」的菜单` : `${own.length} 个地方的菜单`;
    void logEvent("menu_shared", { places: own.length, dishes: own.reduce((a, m) => a + m.items.length, 0), chars: url.length });
    try {
      if (navigator.share) {
        await navigator.share({ title: `蛋白钱包 · ${title}`, text: `${title},按每块钱蛋白排好了,点开就能用,不用再拍。`, url });
        return;
      }
    } catch {
      /* cancelled or not allowed: fall through to copying */
    }
    try {
      await navigator.clipboard.writeText(url);
      flash("链接已复制,发给同学就行");
    } catch {
      window.prompt("复制这个链接发给同学", url);
    }
  }

  /** The user accepted the places from a share link: store them. Same-named places are updated. */
  async function acceptIncoming(incoming: IncomingMenu[]) {
    let existing = await listMenus();
    let last: SavedMenu | null = null;
    for (const inc of incoming) {
      const venue: SavedMenu = { ...upsertMenu(existing, inc.name, inc.items, newId(), nowMs()), shared_ts: inc.scanned_ts || nowMs() };
      await saveMenu(venue);
      existing = [venue, ...existing.filter((m) => m.id !== venue.id)];
      last = venue;
    }
    void logEvent("menu_imported", { places: incoming.length, dishes: incoming.reduce((a, m) => a + m.items.length, 0) });
    setMenus(await listMenus());
    if (incoming.length === 1 && last) await openSaved(last);
    else {
      setPhase({ kind: "input" });
      flash(`存好了 ${incoming.length} 个地方,首页清单已经用上`);
    }
  }

  async function renameVenue(name: string) {
    const cur = rankingRef.current;
    const clean = name.trim();
    if (!cur || !clean || clean === cur.venue.name) return;
    const venue = { ...cur.venue, name: clean };
    await saveMenu(venue);
    rankingRef.current = { ...cur, venue };
    setMenus(await listMenus());
  }

  async function deleteVenue() {
    const cur = rankingRef.current;
    if (!cur) return;
    if (!(await confirm({ title: `删除「${cur.venue.name}」?`, body: "首页的清单里不再出现这里的菜。", confirmLabel: "删除", danger: true }))) return;
    await deleteMenu(cur.venue.id);
    rankingRef.current = null;
    setMenus(await listMenus());
    setPhase({ kind: "input" });
  }

  /** A row of the ranking was tapped: hand the dish to the normal confirm card. */
  function pickDish(d: RankedDish, position: number, sort: MenuSort) {
    void logEvent("rank_picked", { where: "menu", position, sort, cpg: Math.round(d.cpg * 10) / 10, over: d.over, source: d.source });
    const merchant = rankingRef.current?.venue.name ?? null; // the place name, so the record lines up with the saved menu
    setPhase({
      kind: "confirm",
      inputType: "menu",
      result: { ok: true, kind: "meal", merchant, total_usd: d.price, items: [toEstimateItem(d, merchant)] },
    });
  }

  function backToRanking() {
    if (rankingRef.current) setPhase({ kind: "ranked", ranking: rankingRef.current });
    else setPhase({ kind: "input" });
  }

  function submitText() {
    const content = text.trim();
    if (!content) return;
    if (mode === "menu") void runMenu({ type: "text", content });
    else void runEstimate({ type: "text", content });
  }

  async function onFile(type: PhotoType, file: File) {
    let dataUrl: string;
    try {
      dataUrl = type === "menu" ? await compressImage(file, MENU_IMAGE_PX, 0.85) : await compressImage(file);
    } catch (e) {
      setPhase({
        kind: "error",
        inputType: type,
        message: e instanceof Error ? e.message : "图片无法读取",
        retryable: true,
      });
      return;
    }
    if (type === "menu") void runMenu({ type: "photo", content: dataUrl }, dataUrl);
    else if (type === "photo" || type === "receipt" || type === "grocery") void runEstimate({ type, content: dataUrl }, dataUrl);
  }

  async function onSave(saved: Meal[], meta: { corrected: boolean }) {
    // A dish picked from a menu carries the menu's id, so the daily list still knows it
    // after the place is renamed.
    const menuId = mode === "menu" ? rankingRef.current?.venue.id : undefined;
    const meals = menuId ? saved.map((m) => ({ ...m, menu_id: menuId })) : saved;
    for (const m of meals) await addMeal(m);
    void logEvent("record_saved", {
      input_type: meals[0]?.input_type,
      mode,
      n: meals.length,
      corrected: meta.corrected,
      duration_ms: nowMs() - startTs.current,
    });
    const s = settings ?? (await getSettings());
    if (!s || meals.every((m) => m.kind === "grocery")) {
      router.push("/");
      return;
    }
    // 即时回报: rank this meal within the week and turn today's gap into the cheapest
    // item from the user's own history (PRD 记录成本方案 #3).
    const [today, week, history] = await Promise.all([
      listMealsByDay(),
      listMealsByWeek(),
      listMealsSince(nowMs() - HISTORY_DAYS * 86400e3),
    ]);
    const feedback = buildFeedback(meals, week, today, history, s);
    // 花超提醒: only when what was just saved cost money and today is now past its budget.
    const b = todayBudget(week, s, nowMs());
    const overspend = meals.some((m) => (m.amount_usd ?? 0) > 0) ? overspendLine(b, currency) : null;
    void logEvent("feedback_shown", {
      where: "log",
      rank: feedback.rank?.rank ?? null,
      total: feedback.rank?.total ?? null,
      deficit: Math.round(feedback.deficit),
      suggestion: feedback.suggestion?.name ?? null,
      over_today: b.over,
    });
    setPhase({ kind: "saved", feedback, overspend });
  }

  function another() {
    startTs.current = nowMs();
    setText("");
    void logEvent("record_start", { mode, after_feedback: true });
    setPhase({ kind: "input" });
  }

  function cancel() {
    void logEvent("record_cancelled");
    router.push("/");
  }

  function onVoiceStart() {
    voiceBase.current = text.trim();
    void logEvent("record_start", { voice: true });
  }
  function onVoiceText(t: string, final: boolean) {
    const base = voiceBase.current;
    setText(base ? `${base} ${t}` : t);
    if (final) textareaRef.current?.focus();
  }

  const example =
    mode === "day"
      ? "早饭鸡蛋牛奶 5 元、午饭食堂鸡腿饭 12 元、晚饭外卖黄焖鸡 22 元、一勺蛋白粉"
      : mode === "menu"
        ? "鸡腿饭 12、番茄炒蛋盖饭 8、牛肉面 16、煎饼果子加蛋 8"
        : "例如:食堂红烧鸡腿 + 米饭 12 元";

  return (
    <>
    <div className="space-y-4 py-2">
      <PageHeader
        label="记录"
        title={MODE_TITLE[mode]}
        right={
          phase.kind !== "saved" && (
            <button onClick={cancel} className="press rounded-full bg-white px-3.5 py-1.5 text-sm text-ink-600 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.09)]">
              取消
            </button>
          )
        }
      />

      {phase.kind === "input" && (
        <div className="stagger space-y-4">
          <Segmented
            testId="mode-toggle"
            value={mode}
            options={(["meal", "day", "menu"] as Mode[]).map((m) => ({ value: m, label: MODE_LABEL[m] }))}
            onChange={(m) => {
              setMode(m);
              void logEvent("record_start", { mode: m, switched: true });
            }}
          />

          {mode === "day" && (
            <p key="day-hint" className="rise px-1 text-sm leading-relaxed text-ink-500" data-testid="day-hint">
              睡前一句话,把今天吃的按顿写出来,用顿号分开,带上价格。会拆成一条一条,保存前可以改。
            </p>
          )}

          {mode === "menu" && (
            <div key="menu" className="rise space-y-4">
              <p className="px-1 text-sm leading-relaxed text-ink-500" data-testid="menu-hint">
                常去的窗口、小摊、外卖店,菜单拍一次就存下来,之后首页每天直接按每一块钱换多少克蛋白排好,不用再拍。只是排序,吃什么你定。
              </p>
              {menus.length > 0 && (
                <section className="space-y-2.5" data-testid="saved-venues">
                  <h2 className="label-xs px-1">存过的地方 · 点开直接看</h2>
                  <div className="flex flex-wrap gap-2">
                    {menus.map((m) => (
                      <button key={m.id} onClick={() => openSaved(m)} className="card press flex items-center gap-1.5 rounded-full py-2 pl-3.5 pr-2.5 text-left text-sm" data-testid="venue-chip">
                        <span className="font-medium">{m.name}</span>
                        <span className="num text-xs text-ink-400">{m.items.length} 道</span>
                        <IconChevron className="h-3.5 w-3.5 text-ink-300" />
                      </button>
                    ))}
                  </div>
                  {menus.some((m) => !m.starter) && (
                    <button onClick={() => sharePlaces(menus)} className="press flex items-center gap-1.5 px-1 text-xs font-medium text-ink-600 underline decoration-ink-300 underline-offset-4" data-testid="share-all">
                      <IconShare className="h-3.5 w-3.5" />
                      把我存的地方分享给同学 · 对方不用再拍
                    </button>
                  )}
                </section>
              )}
              <section className="grid grid-cols-2 gap-2.5">
                <label className="btn-primary min-h-[7.5rem] cursor-pointer flex-col gap-1 rounded-[1.5rem] px-2 py-4 text-center">
                  <PhotoInput type="menu" onFile={onFile} />
                  <IconCamera className="h-7 w-7" />
                  <span className="mt-1.5 text-[15px] font-semibold">拍价目牌</span>
                  <span className="text-[11px] font-normal leading-tight text-white/60">窗口、招牌、纸质菜单</span>
                </label>
                <label className="card press flex min-h-[7.5rem] cursor-pointer flex-col items-center justify-center gap-1 px-2 py-4 text-center text-ink-900">
                  <PhotoInput type="menu" onFile={onFile} capture={false} testId="input-menu-file" />
                  <IconImage className="h-7 w-7 text-ink-700" />
                  <span className="mt-1.5 text-[15px] font-semibold">选菜单截图</span>
                  <span className="text-[11px] leading-tight text-ink-500">美团 / 饿了么店铺页</span>
                </label>
              </section>
            </div>
          )}

          {mode === "meal" && (
            <section key="meal" className="rise grid grid-cols-3 gap-2.5">
              {PHOTO_BUTTONS.map((b) => {
                const primary = b.type === "receipt";
                return (
                  <label
                    key={b.type}
                    className={`min-h-[7.75rem] cursor-pointer flex-col gap-1 rounded-[1.5rem] px-2 py-4 text-center ${
                      primary ? "btn-primary" : "card press flex items-center justify-center text-ink-900"
                    }`}
                  >
                    <PhotoInput type={b.type} onFile={onFile} />
                    <span className={primary ? "text-white" : "text-ink-700"}>{b.icon}</span>
                    <span className="mt-1.5 text-[15px] font-semibold">{b.label}</span>
                    <span className={`text-[11px] font-normal leading-tight ${primary ? "text-white/60" : "text-ink-500"}`}>{b.hint}</span>
                  </label>
                );
              })}
            </section>
          )}

          <section className="card p-4">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[15px] font-semibold text-ink-900">{mode === "day" ? "今天吃了什么" : mode === "menu" ? "或者把菜单打出来" : "或者说一句、打一句"}</p>
              <span className="text-[11px] text-ink-400">{mode === "day" ? "一顿一个价格" : mode === "menu" ? "菜名 + 价格" : "带上价格更好"}</span>
            </div>
            <textarea
              ref={textareaRef}
              rows={mode === "day" ? 4 : 3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitText();
                }
              }}
              placeholder={example}
              className="input-base mt-3 resize-none leading-relaxed"
            />
            <div className="mt-3 flex items-center gap-3">
              <VoiceButton onStart={onVoiceStart} onText={onVoiceText} />
              <button
                onClick={submitText}
                disabled={!text.trim()}
                className="btn-primary h-12 flex-1"
              >
                {mode === "day" ? "拆成一条条" : mode === "menu" ? "按每块钱蛋白排" : "解析"}
              </button>
            </div>
          </section>
        </div>
      )}

      {phase.kind === "loading" && (
        <div className="card rise flex flex-col items-center gap-4 px-5 py-10" data-testid="loading-card">
          {phase.preview ? (
            <div className="scan rounded-2xl shadow-[0_0_0_1px_rgb(19_21_19/0.08)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={phase.preview} alt="" className="block max-h-56 object-contain" />
            </div>
          ) : (
            <div className="w-full max-w-[15rem] space-y-2.5" aria-hidden>
              <div className="skeleton h-3 w-full" />
              <div className="skeleton h-3 w-4/5" />
              <div className="skeleton h-3 w-3/5" />
            </div>
          )}
          <p className="flex items-center gap-2 text-sm text-ink-500" role="status">
            <span className="dots flex gap-1 text-ink-900" aria-hidden><i /><i /><i /></span>
            {phase.inputType === "menu" ? "在读菜单…" : "AI 解析中…"}
          </p>
        </div>
      )}

      {phase.kind === "error" && (
        <div className="rise space-y-4 rounded-3xl bg-warn-50 p-4 shadow-[inset_0_0_0_1px_rgb(148_69_15/0.14)]" role="alert">
          <p className="text-[15px] font-medium leading-relaxed text-warn-700">{phase.message}</p>
          <div className="flex gap-3">
            {phase.retryable && phase.inputType === "text" && (
              <button onClick={submitText} className="btn-primary flex-1 py-3">
                重试
              </button>
            )}
            {phase.inputType !== "text" && (
              <label className="btn-primary flex-1 cursor-pointer py-3 text-center">
                <PhotoInput type={phase.inputType as PhotoType} onFile={onFile} />
                重拍
              </label>
            )}
            <button
              onClick={() => setPhase({ kind: "input" })}
              className="btn-secondary flex-1 py-3"
            >
              改用文字输入
            </button>
          </div>
        </div>
      )}

      {phase.kind === "confirm" && (
        <ConfirmCard
          result={phase.result}
          inputType={phase.inputType}
          currency={currency}
          onSave={onSave}
          onCancel={phase.inputType === "menu" ? backToRanking : cancel}
        />
      )}

      {phase.kind === "ranked" && (
        <MenuRanking
          key={phase.ranking.venue.id}
          venueName={phase.ranking.venue.name}
          items={phase.ranking.venue.items}
          spendable={phase.ranking.spendable}
          deficit={phase.ranking.deficit}
          over={phase.ranking.over}
          currency={currency}
          onPick={pickDish}
          onBack={() => setPhase({ kind: "input" })}
          onRename={renameVenue}
          onDelete={deleteVenue}
          onShare={phase.ranking.venue.starter ? undefined : () => sharePlaces([phase.ranking.venue])}
          origin={phase.ranking.venue.starter ? "starter" : phase.ranking.venue.shared_ts ? "shared" : "own"}
          scannedOn={phase.ranking.venue.shared_ts ? fmtDate(phase.ranking.venue.shared_ts) : undefined}
        />
      )}

      {phase.kind === "incoming" && (
        <div className="stagger space-y-4" data-testid="incoming">
          <div className="card space-y-3 p-5">
            <h2 className="text-xl font-semibold tracking-tight">同学分享给你的菜单</h2>
            <ul className="divide-y divide-ink-100">
              {phase.menus.map((m) => (
                <li key={m.name} className="flex items-baseline justify-between gap-2 py-2.5">
                  <span className="min-w-0 truncate text-[15px] font-medium">{m.name}</span>
                  <span className="num shrink-0 text-xs text-ink-500">
                    {m.items.length} 道{m.scanned_ts ? ` · 拍于 ${fmtDate(m.scanned_ts)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs leading-relaxed text-ink-500">
              存下来之后,首页的清单每天会把这些地方的菜和你记过的一起按每块钱蛋白排,你不用再拍。价格可能已经变了,数字也没经过你核对;和你已存的地方同名的会被更新。
            </p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => setPhase({ kind: "input" })} className="btn-secondary flex-1 py-3.5">
              不用了
            </button>
            <button onClick={() => acceptIncoming(phase.menus)} className="btn-primary flex-[2] py-3.5" data-testid="accept-incoming">
              存下来
            </button>
          </div>
        </div>
      )}

      {phase.kind === "saved" && (
        <FeedbackCard feedback={phase.feedback} overspend={phase.overspend} currency={currency} onDone={() => router.push("/")} onMore={another} />
      )}

    </div>
      {confirmNode}
      <Toast message={toast} />
    </>
  );
}

/** Hidden file input; wrapped in a <label> so taps open the camera without JS click(). */
function PhotoInput({
  type,
  onFile,
  capture = true,
  testId,
}: {
  type: PhotoType;
  onFile: (t: PhotoType, f: File) => void;
  capture?: boolean; // false = pick an existing image (a screenshot) instead of opening the camera
  testId?: string;
}) {
  return (
    <input
      type="file"
      accept="image/*"
      capture={capture ? "environment" : undefined}
      className="hidden"
      data-testid={testId ?? `input-${type}`}
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) onFile(type, f);
        e.target.value = "";
      }}
    />
  );
}
