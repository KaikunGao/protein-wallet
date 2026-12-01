// Line icons, one weight (1.6) and one grid (24), so every glyph in the app reads as a set.
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;

function Base({ children, className = "h-6 w-6", ...rest }: P) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
      {...rest}
    >
      {children}
    </svg>
  );
}

/** The brand mark: the hero's gauge reduced to an arc and a point. */
export function Mark(p: P) {
  return (
    <Base strokeWidth="2.2" {...p}>
      <path d="M4 16.5a8 8 0 0 1 16 0" />
      <circle cx="12" cy="16.5" r="1.4" fill="currentColor" stroke="none" />
    </Base>
  );
}

export const IconToday = (p: P) => (
  <Base {...p}>
    <path d="M4 15.5a8 8 0 0 1 16 0" />
    <path d="M12 15.5 15.5 10" />
    <path d="M3.5 19.5h17" />
  </Base>
);
export const IconChart = (p: P) => (
  <Base {...p}>
    <path d="M5 19V11M12 19V5M19 19v-6" />
  </Base>
);
export const IconGear = (p: P) => (
  <Base {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Base>
);
export const IconPlus = (p: P) => (
  <Base strokeWidth="2" {...p}>
    <path d="M12 5v14M5 12h14" />
  </Base>
);
export const IconClose = (p: P) => (
  <Base {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Base>
);
export const IconChevron = (p: P) => (
  <Base {...p}>
    <path d="m9 6 6 6-6 6" />
  </Base>
);
export const IconChevronLeft = (p: P) => (
  <Base {...p}>
    <path d="m15 6-6 6 6 6" />
  </Base>
);
export const IconCheck = (p: P) => (
  <Base strokeWidth="2" {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Base>
);
export const IconReceipt = (p: P) => (
  <Base {...p}>
    <path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z" />
    <path d="M9 8h6M9 12h6M9 16h3.5" />
  </Base>
);
export const IconPlate = (p: P) => (
  <Base {...p}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4.5" />
  </Base>
);
export const IconCart = (p: P) => (
  <Base {...p}>
    <path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 8H6.5" />
    <circle cx="9.5" cy="20" r="1.2" />
    <circle cx="16.5" cy="20" r="1.2" />
  </Base>
);
export const IconCamera = (p: P) => (
  <Base {...p}>
    <path d="M4 8.5a2 2 0 0 1 2-2h1.6l1.2-2h6.4l1.2 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <circle cx="12" cy="13" r="3.4" />
  </Base>
);
export const IconImage = (p: P) => (
  <Base {...p}>
    <rect x="4" y="5" width="16" height="14" rx="2.5" />
    <path d="m4.5 16 4.2-4.2a1 1 0 0 1 1.4 0L15 16.7M13.5 14.5l1.8-1.8a1 1 0 0 1 1.4 0l2.8 2.8" />
    <circle cx="15.5" cy="9" r="1.2" />
  </Base>
);
export const IconMenu = (p: P) => (
  <Base {...p}>
    <rect x="5" y="3.5" width="14" height="17" rx="2.5" />
    <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" />
  </Base>
);
export const IconMoon = (p: P) => (
  <Base {...p}>
    <path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z" />
  </Base>
);
export const IconShare = (p: P) => (
  <Base {...p}>
    <path d="M12 15V4M8 7.5 12 4l4 3.5" />
    <path d="M6 12v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6" />
  </Base>
);
export const IconTrash = (p: P) => (
  <Base {...p}>
    <path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4L17 7" />
  </Base>
);
export const IconMic = (p: P) => (
  <Base {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </Base>
);
export const IconStop = (p: P) => (
  <Base {...p}>
    <rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" stroke="none" />
  </Base>
);
export const IconSpark = (p: P) => (
  <Base {...p}>
    <path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.6 6.6l2.3 2.3M15.1 15.1l2.3 2.3M17.4 6.6l-2.3 2.3M8.9 15.1l-2.3 2.3" />
  </Base>
);
