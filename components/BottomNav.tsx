"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconChart, IconGear, IconPlus, IconToday } from "@/components/ui/icons";

const TABS = [
  { href: "/", label: "今日", Icon: IconToday },
  { href: "/weekly", label: "周报", Icon: IconChart },
  { href: "/settings", label: "设置", Icon: IconGear },
] as const;

/**
 * Floating dock: three places on a glass bar, and the one action (记一餐) as its own
 * button at the thumb's corner. On the record page the plus turns into a close.
 */
export default function BottomNav() {
  const pathname = usePathname();
  const index = TABS.findIndex((t) => t.href === pathname);
  const logging = pathname === "/log";
  return (
    <nav className="dock" aria-label="主导航">
      <div className="dock-row">
        <div className="dock-bar glass" style={{ "--i": Math.max(0, index) } as React.CSSProperties}>
          <span className="dock-thumb" style={{ opacity: index < 0 ? 0 : 1 }} aria-hidden />
          {TABS.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="dock-tab">
              <Icon className="h-[22px] w-[22px]" />
              {label}
            </Link>
          ))}
        </div>
        <Link
          href={logging ? "/" : "/log"}
          aria-label={logging ? "关闭,回今日" : "记一餐"}
          aria-current={logging ? "page" : undefined}
          data-open={logging}
          className="dock-fab"
          data-testid="dock-fab"
        >
          <IconPlus className="h-7 w-7" />
        </Link>
      </div>
    </nav>
  );
}
