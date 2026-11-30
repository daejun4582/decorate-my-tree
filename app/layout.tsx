import type { Metadata, Viewport } from "next";
import { Jua, Gowun_Dodum } from "next/font/google";
import "./globals.css";
import MalangDock from "@/components/MalangDock";

const jua = Jua({ weight: "400", subsets: ["latin"], variable: "--font-title", display: "swap" });
const gowun = Gowun_Dodum({ weight: "400", subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "메리 트리스마스 · 내 트리를 꾸며조!",
  description: "말랑산타와 함께하는 메리 트리스마스 — 나만의 3D 크리스마스 트리를 만들고, 친구들에게 편지를 받아보세요 🎄",
};
export const viewport: Viewport = { themeColor: "#2a1f2e", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${jua.variable} ${gowun.variable}`}>
      <body>
        {children}
        {/* 어디서나 따라다니는 말랑 비서 (화면을 옮겨도 이어져요) */}
        <MalangDock />
      </body>
    </html>
  );
}
