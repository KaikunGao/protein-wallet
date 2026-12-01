import type { Confidence, Source } from "@/lib/types";

export const CONF_LABEL: Record<Confidence, string> = { high: "高", medium: "中", low: "低" };

/** PRD: high = solid border; medium/low = dashed border. */
export function confidenceBorder(conf: Confidence | null): string {
  return conf === "high" ? "border-[1.5px] border-solid border-brand-600" : "border-[1.5px] border-dashed border-ink-300";
}

// One label per data tier so the user can see where a number came from. The tier is told by
// the dot, not by a background colour: filled green = published numbers, half = a table nobody has
// checked row by row, hollow = an estimate.
type Tier = "lit" | "half" | "hollow";
const SOURCE_STYLE: Record<Source, { label: string; tier: Tier }> = {
  official_table: { label: "官方数据", tier: "lit" },
  dining_menu: { label: "食堂菜单", tier: "lit" },
  reference_table: { label: "参考数据·未核实", tier: "half" },
  visual_estimate: { label: "目测估算", tier: "hollow" },
  text_estimate: { label: "目测估算", tier: "hollow" },
  label: { label: "标签数据", tier: "lit" },
  ingredient_table: { label: "食材表·未核实", tier: "half" },
};

const DOT: Record<Tier, string> = {
  lit: "bg-brand-500 shadow-[0_0_0_1px_rgb(23_105_77/0.6)]",
  half: "bg-[linear-gradient(90deg,var(--color-ink-500)_50%,transparent_50%)] shadow-[0_0_0_1px_var(--color-ink-500)]",
  hollow: "shadow-[0_0_0_1px_var(--color-ink-400)]",
};

export default function ConfidenceBadge({
  confidence,
  source,
}: {
  confidence: Confidence | null;
  source: Source | null;
}) {
  if (!confidence) return null;
  const s = SOURCE_STYLE[source ?? "visual_estimate"] ?? SOURCE_STYLE.visual_estimate;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-ink-50 py-0.5 pl-2 pr-2.5 text-[11px] font-medium tracking-normal text-ink-600 shadow-[inset_0_0_0_1px_rgb(19_21_19/0.07)]">
      <i className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[s.tier]}`} aria-hidden />
      {s.label} · 置信度{CONF_LABEL[confidence]}
    </span>
  );
}
