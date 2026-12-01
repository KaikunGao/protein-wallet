"use client";

/** Two or three exclusive choices; the white thumb slides to the chosen one. */
export default function Segmented<T extends string>({
  value,
  options,
  onChange,
  testId,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  testId?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="seg" role="tablist" data-testid={testId} style={{ "--n": options.length, "--i": index } as React.CSSProperties}>
      <span className="seg-thumb" aria-hidden />
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)} className="seg-item">
          {o.label}
        </button>
      ))}
    </div>
  );
}
