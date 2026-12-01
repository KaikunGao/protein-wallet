import type { Metadata, Viewport } from "next";
import "./globals.css";
import AppScroll from "@/components/AppScroll";
import BottomNav from "@/components/BottomNav";
import DbGuard from "@/components/DbGuard";
import { Mark } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "蛋白钱包",
  description: "拍外卖订单或小票同时记账 + 记营养:每一块钱换到多少克蛋白质",
  applicationName: "蛋白钱包",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "蛋白钱包",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#f2f1ed", // the paper colour, so the status bar and the page read as one surface
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full text-ink-900">
        <div className="ambient" aria-hidden />
        {/* DECISION: single column, phone-first per PRD. On wide screens the same column sits
            in a glass frame in the middle of the page (see .stage / .frame / .shell in globals.css). */}
        <div className="stage">
          <p className="stage-note stage-note--tl" aria-hidden>
            <span className="flex items-center gap-2 text-sm font-semibold tracking-wide text-ink-900">
              <Mark className="h-5 w-5 text-brand-600" />
              蛋白钱包
            </span>
            <span className="mt-1 block">每一块钱换到多少克蛋白质</span>
          </p>
          <div className="frame">
            <div className="shell">
              <AppScroll>
                <DbGuard />
                {children}
              </AppScroll>
              <BottomNav />
            </div>
          </div>
          <p className="stage-note stage-note--br" aria-hidden>
            为手机设计
            <span className="block text-ink-400">数据只存在这台设备的浏览器里</span>
          </p>
        </div>
      </body>
    </html>
  );
}
