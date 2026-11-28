// 트리를 만든 친구 목록 (아이디, 닉네임만 — 비밀번호 정보는 절대 안 보내요)
import { NextResponse } from "next/server";
import { listUsersWithTree } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const users = await listUsersWithTree();
  return NextResponse.json({ users });
}
