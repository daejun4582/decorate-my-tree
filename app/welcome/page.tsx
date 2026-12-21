// 카카오로 처음 온 사람 — 아이디(트리 주소)와 닉네임 정하기, 또는 예전 아이디 연결하기
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { readTicket } from "@/lib/auth";
import { PENDING_COOKIE } from "@/lib/kakao";
import WelcomeForm from "./WelcomeForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "환영해요" };

export default async function WelcomePage() {
  const t = await readTicket(PENDING_COOKIE);
  if (!t?.id) redirect("/login");
  return <WelcomeForm nickname={t.nickname ?? ""} />;
}
