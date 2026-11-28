import type { Metadata, Viewport } from "next";
import { Jua, Gowun_Dodum } from "next/font/google";
import "./globals.css";

const jua = Jua({ weight: "400", subsets: ["latin"], variable: "--font-title", display: "swap" });
const gowun = Gowun_Dodum({ weight: "400", subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "내 트리를 꾸며조!",
  description: "나만의 3D 크리스마스 트리를 만들고, 친구들에게 편지를 받아보세요 🎄",
};
export const viewport: Viewport = { themeColor: "#2a1f2e", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${jua.variable} ${gowun.variable}`}>
      <body>{children}</body>
    </html>
  );
}
