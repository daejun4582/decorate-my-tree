// 내 트리 링크를 카톡에 보냈을 때: "민서의 트리에 편지를 달아 주세요" 로 보이게 해요
import type { Metadata } from "next";
import { getUser } from "@/lib/auth";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const user = await getUser(username.toLowerCase()).catch(() => null);
  if (!user) return {};
  const title = `${user.nickname}의 트리에 편지를 달아 주세요`;
  const description = "가입 없이 쓸 수 있고, 편지는 크리스마스에 열려요";
  return {
    title: `${user.nickname}의 트리 · 메리 트리스마스`, description,
    openGraph: { type: "website", locale: "ko_KR", siteName: "메리 트리스마스", title, description, images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
  };
}
export default function TreeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
