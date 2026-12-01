"use client";

import { useState } from "react";
import ConfidenceBadge, { confidenceBorder } from "./ConfidenceBadge";
import { IconTrash } from "@/components/ui/icons";
import type { EstimateResponse, Portion } from "@/lib/estimate/schema";
import { logEvent, newId } from "@/lib/db";
import { CURRENCIES, currencyOf, type Currency } from "@/lib/money";
import type { Confidence, InputType, Meal, Source } from "@/lib/types";

type OkResponse = Extract<EstimateResponse, { ok: true }>;

interface Draft {
  key: string;
  meal_name: string;
  merchant: string | null;
  amount: string; // keep as string while editing
  kcal_low: string;
  kcal_high: string;
  protein_low_g: string;
  protein_high_g: string;
  confidence: Confidence;
  basis: string;
  source: Source;
  corrected: boolean;
  // one-tap portion follow-up: the estimate's assumed portion and the factor the user picked
  portion: Portion | null;
  base: { kl: number; kh: number; pl: number; ph: number };
  factor: number;
}

const FACTORS = [0.5, 1, 1.5, 2];

function toDrafts(r: OkResponse): Draft[] {
  if (r.kind !== "meal") return [];
  return r.items.map((it) => ({
    key: newId(),
    meal_name: it.meal_name,
    merchant: it.merchant,
    amount: it.amount_usd != null ? String(it.amount_usd) : "",
    kcal_low: String(it.kcal_low),
    kcal_high: String(it.kcal_high),
    protein_low_g: String(it.protein_low_g),
    protein_high_g: String(it.protein_high_g),
    confidence: it.confidence,
    basis: it.basis,
    source: it.source,
    corrected: false,
    portion: it.portion ?? null,
    base: { kl: it.kcal_low, kh: it.kcal_high, pl: it.protein_low_g, ph: it.protein_high_g },
    factor: 1,
  }));
}

function num(s: string): number | null {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
}

function fmtQty(n: number): string {
  const r = Math.round(n * 100) / 100;
  if (r === 0.5) return "半";
  return Number.isInteger(r) ? String(r) : String(r);
}

export default function ConfirmCard({
  result,
  inputType,
  currency,
  onSave,
  onCancel,
}: {
  result: OkResponse;
  inputType: InputType;
  currency?: Currency;
  onSave: (meals: Meal[], meta: { corrected: boolean }) => void;
  onCancel: () => void;
}) {
  const [drafts, setDrafts] = useState<Draft[]>(() => toDrafts(result));
  const [groceryAmount, setGroceryAmount] = useState(
    result.kind === "grocery" && result.total_usd != null ? String(result.total_usd) : "",
  );
  const [groceryMerchant, setGroceryMerchant] = useState(result.merchant ?? "");
  const [ingredients, setIngredients] = useState(
    result.kind === "grocery" ? result.ingredients.join("\n") : "",
  );
  const [groceryCorrected, setGroceryCorrected] = useState(false);
  const sym = CURRENCIES[currencyOf(currency)].symbol;

  function edit(key: string, field: keyof Draft, value: string) {
    // Side effects stay outside the updater (StrictMode double-invokes updaters).
    const target = drafts.find((d) => d.key === key);
    if (target && !target.corrected) void logEvent("record_corrected", { field, input_type: inputType });
    setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, [field]: value, corrected: true } : d)));
  }
  function setFactor(key: string, factor: number) {
    void logEvent("record_corrected", { field: "portion", factor, input_type: inputType });
    setDrafts((ds) =>
      ds.map((d) =>
        d.key === key
          ? {
              ...d,
              factor,
              kcal_low: String(Math.round(d.base.kl * factor)),
              kcal_high: String(Math.round(d.base.kh * factor)),
              protein_low_g: String(Math.round(d.base.pl * factor)),
              protein_high_g: String(Math.round(d.base.ph * factor)),
              corrected: d.corrected || factor !== 1,
            }
          : d,
      ),
    );
  }
  function remove(key: string) {
    void logEvent("record_corrected", { field: "remove_item", input_type: inputType });
    setDrafts((ds) => ds.filter((d) => d.key !== key));
  }

  function save() {
    const ts = Date.now();
    if (result.kind === "grocery") {
      const meal: Meal = {
        id: newId(),
        ts,
        kind: "grocery",
        input_type: "grocery",
        meal_name: `${groceryMerchant || "买菜"} 买菜`,
        merchant: groceryMerchant || null,
        amount_usd: num(groceryAmount),
        kcal_low: null,
        kcal_high: null,
        protein_low_g: null,
        protein_high_g: null,
        confidence: null,
        basis: "买菜小票,只记花销",
        source: null,
        user_corrected: groceryCorrected,
        ingredients: ingredients.split("\n").map((s) => s.trim()).filter(Boolean),
      };
      onSave([meal], { corrected: groceryCorrected });
      return;
    }
    const meals: Meal[] = drafts.map((d) => {
      const amountRaw = num(d.amount);
      const amount_usd = amountRaw ?? null;
      return {
        id: newId(),
        ts,
        kind: "meal",
        input_type: inputType,
        meal_name: d.meal_name.trim() || "未命名餐食",
        merchant: d.merchant,
        amount_usd,
        kcal_low: num(d.kcal_low) ?? 0,
        kcal_high: num(d.kcal_high) ?? 0,
        protein_low_g: num(d.protein_low_g) ?? 0,
        protein_high_g: num(d.protein_high_g) ?? 0,
        confidence: d.confidence,
        basis: d.factor !== 1 ? `${d.basis}(份量按 ×${d.factor} 修正)` : d.basis,
        source: d.source,
        user_corrected: d.corrected,
        portion_factor: d.factor,
      };
    });
    onSave(meals, { corrected: drafts.some((d) => d.corrected) });
  }

  const canSave =
    result.kind === "grocery" ? num(groceryAmount) != null || ingredients.trim() !== "" : drafts.length > 0;

  return (
    <div className="stagger space-y-4">
      <p className="px-1 text-sm leading-relaxed text-ink-500">
        {result.kind === "grocery"
          ? "买菜只记花销,不记营养。确认或修改后保存。"
          : "点任意字段可修改。区间是刻意的:估不准就宽一点,不假装精确。"}
      </p>

      {result.kind === "grocery" ? (
        <div className="card space-y-3.5 p-4">
          <Row label="商家">
            <input
              value={groceryMerchant}
              onChange={(e) => { setGroceryMerchant(e.target.value); setGroceryCorrected(true); }}
              className="input-base"
            />
          </Row>
          <Row label={`总金额 ${sym}`}>
            <input
              inputMode="decimal"
              value={groceryAmount}
              onChange={(e) => { setGroceryAmount(e.target.value); setGroceryCorrected(true); }}
              className="input-base num"
              data-testid="grocery-amount"
            />
          </Row>
          <Row label="食材清单(每行一项)">
            <textarea
              rows={5}
              value={ingredients}
              onChange={(e) => { setIngredients(e.target.value); setGroceryCorrected(true); }}
              className="input-base leading-relaxed"
            />
          </Row>
        </div>
      ) : (
        drafts.map((d) => (
          <div key={d.key} className={`card space-y-3.5 p-4 ${confidenceBorder(d.confidence)}`} data-testid="confirm-item">
            <div className="flex items-start justify-between gap-2">
              <input
                value={d.meal_name}
                onChange={(e) => edit(d.key, "meal_name", e.target.value)}
                className="-mx-1.5 w-full rounded-xl px-1.5 py-0.5 text-xl font-semibold tracking-tight outline-none transition-colors focus:bg-ink-50"
                aria-label="餐食名"
              />
              {drafts.length > 1 && (
                <button onClick={() => remove(d.key)} className="press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-50 text-ink-500" aria-label="删除这一项">
                  <IconTrash className="h-4 w-4" />
                </button>
              )}
            </div>
            <ConfidenceBadge confidence={d.confidence} source={d.source} />

            {/* Portion follow-up: one tap rescales both ranges. */}
            <div
              className={`rounded-2xl p-3 ${d.portion?.unsure ? "bg-warn-50 shadow-[inset_0_0_0_1px_rgb(148_69_15/0.14)]" : "bg-ink-50"}`}
              data-testid="portion-chips"
            >
              <p className={`text-xs leading-relaxed ${d.portion?.unsure ? "font-medium text-warn-700" : "text-ink-600"}`}>
                {d.portion
                  ? d.portion.unsure
                    ? `份量是看图猜的,按 ${fmtQty(d.portion.assumed)} ${d.portion.unit}估。实际吃了多少?`
                    : `按 ${fmtQty(d.portion.assumed)} ${d.portion.unit}算。吃得不一样就点一下:`
                  : "份量不一样就点一下:"}
              </p>
              <div className="mt-2 flex gap-1.5">
                {FACTORS.map((f) => {
                  const active = d.factor === f;
                  const label = d.portion
                    ? `${fmtQty(d.portion.assumed * f)} ${d.portion.unit}`
                    : f === 0.5 ? "半份" : `${f} 份`;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFactor(d.key, f)}
                      aria-pressed={active}
                      className={`press num flex-1 rounded-xl py-2 text-sm ${
                        active ? "bg-brand-600 font-semibold text-white shadow-[0_8px_16px_-10px_rgb(19_92_68/0.7)]" : "bg-white text-ink-600 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.07)]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Row label={`金额 ${sym}`}>
              <input
                inputMode="decimal"
                value={d.amount}
                onChange={(e) => edit(d.key, "amount", e.target.value)}
                placeholder="没有价格就留空"
                className="input-base num"
                aria-label="金额"
              />
            </Row>
            <div className="grid grid-cols-2 gap-3">
              <Row label="热量 kcal">
                <RangeInput low={d.kcal_low} high={d.kcal_high} onLow={(v) => edit(d.key, "kcal_low", v)} onHigh={(v) => edit(d.key, "kcal_high", v)} />
              </Row>
              <Row label="蛋白质 g">
                <RangeInput low={d.protein_low_g} high={d.protein_high_g} onLow={(v) => edit(d.key, "protein_low_g", v)} onHigh={(v) => edit(d.key, "protein_high_g", v)} />
              </Row>
            </div>
            <Row label="依据">
              <textarea
                rows={3}
                value={d.basis}
                onChange={(e) => edit(d.key, "basis", e.target.value)}
                className="input-base text-sm leading-relaxed"
                aria-label="依据"
              />
            </Row>
          </div>
        ))
      )}

      {/* The two actions stay in reach above the dock however long the list is. */}
      <div className="glass sticky bottom-[calc(var(--dock-h)+1.6rem+env(safe-area-inset-bottom))] z-10 flex gap-2.5 rounded-[1.4rem] p-2">
        <button onClick={onCancel} className="btn-secondary flex-1 py-3">
          取消
        </button>
        <button onClick={save} disabled={!canSave} className="btn-primary flex-[2] py-3">
          确认保存
        </button>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label-xs mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}

function RangeInput({
  low, high, onLow, onHigh,
}: { low: string; high: string; onLow: (v: string) => void; onHigh: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1">
      <input inputMode="numeric" value={low} onChange={(e) => onLow(e.target.value)} className="input-base num px-1 text-center" aria-label="下限" />
      <span className="text-ink-300">–</span>
      <input inputMode="numeric" value={high} onChange={(e) => onHigh(e.target.value)} className="input-base num px-1 text-center" aria-label="上限" />
    </div>
  );
}
