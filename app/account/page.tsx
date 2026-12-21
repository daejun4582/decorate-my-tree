// 내 계정 — 카카오 연결, 비밀번호 바꾸기, 로그아웃
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUsername, getUser, readTicket } from "@/lib/auth";
import { hasKakao } from "@/lib/db";
import { kakaoReady, RESET_COOKIE } from "@/lib/kakao";
import AccountForms from "./AccountForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "내 계정" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ kakao?: string }> }) {
  const name = await currentUsername();
  const user = name ? await getUser(name) : null;
  if (!user) redirect("/login");
  const on = kakaoReady();
  return (
    <AccountForms username={user.username} nickname={user.nickname} hasTree={user.hasTree} hasPassword={!!user.hash}
      kakao={on} linked={on && (await hasKakao(user.username))} notice={(await searchParams).kakao}
      verified={(await readTicket(RESET_COOKIE))?.user === user.username} />
  );
}
