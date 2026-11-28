// 트리를 만든 친구 목록 (아이디, 닉네임만 — 비밀번호 정보는 절대 안 보내요)
import { NextResponse } from "next/server";
import { readAll } from "@/lib/store";
import type { User } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const users = (await readAll<User>("users/"))
    .filter((u) => u.hasTree)
    .map((u) => ({ username: u.username, nickname: u.nickname }))
    .sort((a, b) => a.nickname.localeCompare(b.nickname, "ko"));
  return NextResponse.json({ users });
}
