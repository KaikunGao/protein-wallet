"use client";

import { useState } from "react";
import Sheet from "@/components/ui/Sheet";
import { IconClose } from "@/components/ui/icons";
import { CURRENCIES, currencyOf, type Currency } from "@/lib/money";
import type { Meal } from "@/lib/types";

function num(s: string): number | null {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
}

/** Bottom sheet to edit a saved record. Grocery rows only expose name and amount. */
export default function MealEditor({
  meal,
  currency,
  onSave,
  onDelete,
  onClose,
}: {
  meal: Meal;
  currency?: Currency;
  onSave: (m: Meal) => void;
  onDelete: (m: Meal) => void;
  onClose: () => void;
}) {
  const sym = CURRENCIES[currencyOf(currency)].symbol;
  const [name, setName] = useState(meal.meal_name);
  const [amount, setAmount] = useState(meal.amount_usd != null ? String(meal.amount_usd) : "");
  const [kl, setKl] = useState(meal.kcal_low != null ? String(meal.kcal_low) : "");
  const [kh, setKh] = useState(meal.kcal_high != null ? String(meal.kcal_high) : "");
  const [pl, setPl] = useState(meal.protein_low_g != null ? String(meal.protein_low_g) : "");
  const [ph, setPh] = useState(meal.protein_high_g != null ? String(meal.protein_high_g) : "");
  const isMeal = meal.kind === "meal";

  function save() {
    onSave({
      ...meal,
      meal_name: name.trim() || meal.meal_name,
      amount_usd: num(amount),
      kcal_low: isMeal ? (num(kl) ?? 0) : null,
      kcal_high: isMeal ? (num(kh) ?? 0) : null,
      protein_low_g: isMeal ? (num(pl) ?? 0) : null,
      protein_high_g: isMeal ? (num(ph) ?? 0) : null,
      user_corrected: true,
    });
  }

  return (
    <Sheet onClose={onClose} label="修改记录" testId="meal-editor">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold tracking-tight">修改记录</h2>
        <button onClick={onClose} className="press -mr-1 flex h-9 w-9 items-center justify-center rounded-full bg-ink-50 text-ink-500" aria-label="关闭">
          <IconClose className="h-[18px] w-[18px]" />
        </button>
      </div>
      <div className="mt-4 space-y-3.5">
        <Field label="名称">
          <input value={name} onChange={(e) => setName(e.target.value)} className="input-base" aria-label="名称" />
        </Field>
        <Field label={`金额 ${sym}`}>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="input-base num" placeholder="留空 = 没花钱" aria-label="金额" />
        </Field>
        {isMeal && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="热量 kcal">
              <div className="flex items-center gap-1">
                <input inputMode="numeric" value={kl} onChange={(e) => setKl(e.target.value)} className="input-base num px-1 text-center" aria-label="热量下限" />
                <span className="text-ink-300">–</span>
                <input inputMode="numeric" value={kh} onChange={(e) => setKh(e.target.value)} className="input-base num px-1 text-center" aria-label="热量上限" />
              </div>
            </Field>
            <Field label="蛋白质 g">
              <div className="flex items-center gap-1">
                <input inputMode="numeric" value={pl} onChange={(e) => setPl(e.target.value)} className="input-base num px-1 text-center" aria-label="蛋白下限" />
                <span className="text-ink-300">–</span>
                <input inputMode="numeric" value={ph} onChange={(e) => setPh(e.target.value)} className="input-base num px-1 text-center" aria-label="蛋白上限" />
              </div>
            </Field>
          </div>
        )}
        {isMeal && meal.basis && <p className="rounded-2xl bg-ink-50 px-3.5 py-2.5 text-xs leading-relaxed text-ink-500">依据:{meal.basis}</p>}
      </div>
      <div className="mt-5 flex gap-3">
        <button onClick={() => onDelete(meal)} className="btn-secondary px-5 py-3.5 text-danger">删除</button>
        <button onClick={save} className="btn-primary flex-1 py-3.5">保存修改</button>
      </div>
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label-xs mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}
