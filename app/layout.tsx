import type { Metadata, Viewport } from "next";
import { Jua, Gowun_Batang, Gowun_Dodum } from "next/font/google";
import "./globals.css";
import MalangDock from "@/components/MalangDock";
import VisitCounter from "@/components/VisitCounter";

const jua = Jua({ weight: "400", subsets: ["latin"], variable: "--font-title", display: "swap" });
const gowun = Gowun_Dodum({ weight: "400", subsets: ["latin"], variable: "--font-body", display: "swap" });
const batang = Gowun_Batang({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-story", display: "swap", preload: false }); // 인스타 스토리 그림에만 써요 (lib/treeShot.ts)

// 카톡 등에 링크를 보냈을 때 뜨는 그림과 글 (트리 링크는 app/tree/[username]/layout.tsx)
const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://tree-letters-theta.vercel.app";
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  openGraph: {
    type: "website", locale: "ko_KR", siteName: "메리 트리스마스",
    title: "메리 트리스마스", description: "내 트리를 꾸미고 링크를 보내면 친구들이 편지를 장식으로 달아 줘요",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "편지가 달린 크리스마스 트리" }],
  },
  twitter: { card: "summary_large_image" },
  title: "메리 트리스마스 · 내 트리를 꾸며조!",
  description: "말랑산타와 함께하는 메리 트리스마스 — 나만의 3D 크리스마스 트리를 만들고, 친구들에게 편지를 받아보세요 🎄",
};
export const viewport: Viewport = { themeColor: "#232463", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${jua.variable} ${gowun.variable} ${batang.variable}`}>
      <body>
        {children}
        {/* 어디서나 따라다니는 말랑 비서 (화면을 옮겨도 이어져요) */}
        <MalangDock />
        <VisitCounter />
      </body>
    </html>
  );
}
