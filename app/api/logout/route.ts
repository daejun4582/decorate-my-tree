import { NextResponse } from "next/server";
import { clearSession, clearTicket } from "@/lib/auth";
import { RESET_COOKIE } from "@/lib/kakao";

export async function POST() {
  await clearSession();
  await clearTicket(RESET_COOKIE);
  return NextResponse.json({ ok: true });
}
