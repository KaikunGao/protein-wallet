"use client";

import { useState } from "react";
import ConfidenceBadge from "./ConfidenceBadge";
import Segmented from "@/components/ui/Segmented";
import { IconShare, IconTrash } from "@/components/ui/icons";
import { MENU_TOP, rankMenu, type MenuItem, type MenuSort, type RankedDish } from "@/lib/menu-rank";
import { cpgUnit, fmtMoney, type Currency } from "@/lib/money";

/**
 * 拍菜单做决策 (PRD F0-2): the parsed menu, ordered by one visible key. The order comes
 * from rankMenu(), not from the model. Copy states facts ("每块钱蛋白最多的三样") and never
 * says what the user should eat.
 */
export default function MenuRanking({
  venueName,
  items,
  spendable,
  deficit,
  over,
  currency,
  onPick,
  onBack,
  onRename,
  onDelete,
  onShare,
  origin = "own",
  scannedOn,
}: {
  venueName: string; // the menu is kept under this name as a place the user goes to
  items: MenuItem[];
  spendable: number | null;
  deficit: number | null;
  over?: number | null; // how far today is already past its budget
  currency?: Currency;
  onPick: (d: RankedDish, position: number, sort: MenuSort) => void;
  onBack: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onShare?: () => void; // make a link other people can import (not offered for the starter list)
  origin?: "own" | "shared" | "starter";
  scannedOn?: string; // for a shared menu: the day the sharer scanned it
}) {
  const [sort, setSort] = useState<MenuSort>("cpg");
  const [name, setName] = useState(venueName);
  const { ranked, unranked } = rankMenu(items, sort, spendable);
  const top = ranked.slice(0, MENU_TOP);
  const rest = ranked.slice(MENU_TOP);
  const unit = cpgUnit(currency);

  const row = (d: RankedDish, i: number, strong: boolean) => (
    <button
      key={d.id}
      onClick={() => onPick(d, i + 1, sort)}
      className={`flex w-full items-center gap-3 text-left ${strong ? "card press p-3.5" : "rounded-2xl px-2 py-3 transition-colors hover:bg-ink-50 active:bg-ink-100"}`}
      data-testid="menu-row"
    >
      <span
        className={`num flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
          i === 0 ? "bg-brand-600 text-white" : "text-ink-500 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.12)]"
        }`}
      >
        {i + 1}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{d.name}</span>
        <span className="num mt-0.5 block text-xs text-ink-500">
          {fmtMoney(d.price ?? 0, currency)} · 蛋白 {d.protein_low_g}–{d.protein_high_g} g
          {d.over ? " · 超出今天额度" : ""}
        </span>
        {strong && (
          <span className="mt-1.5 block">
            <ConfidenceBadge confidence={d.confidence} source={d.source} />
          </span>
        )}
      </span>
      <span className="shrink-0 text-right">
        <span className="num block text-[17px] font-semibold leading-tight">
          {d.cpg.toFixed(1)}
          <span className="ml-0.5 text-[11px] font-normal tracking-normal text-ink-400">{unit}</span>
        </span>
        <span className="num mt-0.5 block text-[11px] text-ink-400">
          {Math.round(d.cpgLow)}–{Math.round(d.cpgHigh)}
        </span>
      </span>
    </button>
  );

  return (
    <div className="stagger space-y-4" data-testid="menu-ranking">
      {/* 每日清单: the menu is kept as a place, so the home page can rank it every day without a photo. */}
      <div className="card p-4" data-testid="venue-bar">
        <div className="flex items-center gap-2">
          <span className="label-xs shrink-0">已存为</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => onRename(name)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            className="input-base min-w-0 py-2 text-sm font-medium"
            aria-label="地点名称"
          />
          {onShare && (
            <button onClick={onShare} className="press flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand-600 px-3 text-xs font-medium text-white" data-testid="share-venue">
              <IconShare className="h-3.5 w-3.5" />
              分享
            </button>
          )}
          <button onClick={onDelete} className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-50 text-ink-500" aria-label="删除">
            <IconTrash className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-ink-500" data-testid="venue-note">
          {origin === "starter"
            ? "内置的起步清单:超市能买到的基础食材,价格是参考价,以你那里的为准。用不上可以删掉,删了不会再出现。"
            : origin === "shared"
              ? `这是别人分享的菜单${scannedOn ? `,拍于 ${scannedOn}` : ""}。价格可能已经变了,数字也没经过你核对;自己重拍一次这个地方就会更新。`
              : "存下来了。以后首页每天会把这里的菜和你记过的一起排,不用再拍。点「分享」把它发给同学,对方不用再拍。"}
        </p>
      </div>

      <div>
        <p className="num px-1 text-sm leading-relaxed text-ink-600" data-testid="menu-summary">
          读出 {items.length} 道,{ranked.length} 道有价格和蛋白来源,能排。
          {deficit != null && spendable != null && deficit > 0
            ? ` 今天还差 ${Math.round(deficit)} g,${over != null && over > 0 ? `今天已花超 ${fmtMoney(over, currency)}` : `还能花 ${fmtMoney(spendable, currency)}`}。`
            : ""}
        </p>
        <div className="mt-3">
          <Segmented
            value={sort}
            options={[
              { value: "cpg", label: "按每块钱蛋白" },
              { value: "protein", label: "按每份蛋白" },
            ]}
            onChange={setSort}
          />
        </div>
      </div>

      {ranked.length === 0 ? (
        <p className="card-quiet border border-dashed border-ink-200 p-5 text-sm leading-relaxed text-ink-500">这张菜单上没有读到带价格又有蛋白的菜。换个角度重拍,或者把菜名和价格打出来。</p>
      ) : (
        <section className="space-y-2.5">
          <h2 className="label-xs px-1">{sort === "cpg" ? "每块钱蛋白最多的三样" : "每份蛋白最多的三样"} · 点一样去确认并记上</h2>
          {top.map((d, i) => row(d, i, true))}
        </section>
      )}

      {rest.length > 0 && (
        <section className="card px-2 py-1">
          <ol>{rest.map((d, i) => <li key={d.id} className="border-t border-ink-100 first:border-t-0">{row(d, i + MENU_TOP, false)}</li>)}</ol>
        </section>
      )}

      {unranked.length > 0 && (
        <p className="px-1 text-xs leading-relaxed text-ink-500" data-testid="menu-unranked">
          没排进来的 {unranked.length} 样(没读到价格、纯主食或纯蔬菜、或几乎没有蛋白):{unranked.map((u) => u.name).join("、")}
        </p>
      )}

      <p className="px-1 text-xs leading-relaxed text-ink-400">
        顺序是按 {unit} 算出来的,不是推荐。右边小字是 {unit} 的区间:菜单上看不到份量,数字是按菜名估的,区间越宽越没把握。
      </p>

      <button onClick={onBack} className="btn-secondary w-full py-3.5">
        换一张菜单
      </button>
    </div>
  );
}
