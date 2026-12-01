"use client";

import { useEffect, useState } from "react";

// Geometry of the dial, in SVG units. Half circle, opening downwards.
const W = 280;
const H = 158;
const CX = W / 2;
const CY = 146;
const R_OUT = 112; // protein
const R_IN = 93; // today's money
const TICKS = 40;
const SWEEP = "stroke-dashoffset 1.25s cubic-bezier(0.16, 1, 0.3, 1)";

const arc = (r: number) => `M ${CX - r} ${CY} A ${r} ${r} 0 0 1 ${CX + r} ${CY}`;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/**
 * The hero's dial: the outer arc is protein eaten against the target, the thin inner arc
 * is money spent against today's budget. Both sweep in from zero. The outer arc runs through
 * the brand greens and carries a white bead at its tip; everything else is drawn in the
 * card's text colour (currentColor), so the dial follows the card's palette.
 */
export default function Gauge({
  value,
  inner,
  innerWarn = false,
  children,
}: {
  value: number; // 0–1, protein
  inner: number; // 0–1, budget used
  innerWarn?: boolean; // over budget: the inner arc turns warm
  children?: React.ReactNode;
}) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const v = on ? clamp(value) : 0;
  const iv = on ? clamp(inner) : 0;

  return (
    <div className="relative mx-auto w-full max-w-[300px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id="pw-arc" gradientUnits="userSpaceOnUse" x1={CX - R_OUT} y1="0" x2={CX + R_OUT} y2="0">
            <stop offset="0" style={{ stopColor: "var(--color-brand-400)" }} />
            <stop offset="0.55" style={{ stopColor: "var(--color-brand-500)" }} />
            <stop offset="1" style={{ stopColor: "var(--color-brand-700)" }} />
          </linearGradient>
          <filter id="pw-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>

        {/* scale */}
        {Array.from({ length: TICKS + 1 }, (_, i) => {
          const a = Math.PI * (1 - i / TICKS);
          const major = i % 10 === 0;
          const r1 = R_OUT + 11;
          const r2 = r1 + (major ? 7 : 3.5);
          return (
            <line
              key={i}
              x1={CX + Math.cos(a) * r1}
              y1={CY - Math.sin(a) * r1}
              x2={CX + Math.cos(a) * r2}
              y2={CY - Math.sin(a) * r2}
              stroke="currentColor"
              strokeOpacity={major ? 0.4 : 0.17}
              strokeWidth="1"
              strokeLinecap="round"
            />
          );
        })}

        {/* tracks */}
        <path d={arc(R_OUT)} fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="11" strokeLinecap="round" />
        <path d={arc(R_IN)} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="3" strokeLinecap="round" />

        {/* protein: a soft glow underneath, then the arc */}
        <path
          d={arc(R_OUT)} pathLength={100} fill="none" stroke="url(#pw-arc)" strokeWidth="11" strokeLinecap="round"
          strokeDasharray="100 100" strokeDashoffset={100 - v * 100} filter="url(#pw-glow)" opacity={v > 0 ? 0.32 : 0}
          style={{ transition: SWEEP }}
        />
        <path
          d={arc(R_OUT)} pathLength={100} fill="none" stroke="url(#pw-arc)" strokeWidth="11" strokeLinecap="round"
          strokeDasharray="100 100" strokeDashoffset={100 - v * 100} opacity={v > 0 ? 1 : 0}
          style={{ transition: SWEEP }}
        />
        {/* the bead at the tip rides the same curve */}
        <g
          style={{
            transform: `rotate(${v * 180}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transition: "transform 1.25s cubic-bezier(0.16, 1, 0.3, 1)",
            opacity: v > 0.015 ? 1 : 0,
          }}
        >
          <circle cx={CX - R_OUT} cy={CY} r="2.6" fill="#fff" />
        </g>

        {/* money */}
        <path
          d={arc(R_IN)} pathLength={100} fill="none" strokeOpacity={innerWarn ? 1 : 0.6}
          strokeWidth="3" strokeLinecap="round" strokeDasharray="100 100" strokeDashoffset={100 - iv * 100}
          opacity={iv > 0 ? 1 : 0} style={{ transition: SWEEP, stroke: innerWarn ? "var(--color-warn-500)" : "currentColor" }}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">{children}</div>
    </div>
  );
}
