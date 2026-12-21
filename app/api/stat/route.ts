// 링크 공유 횟수 세기 — 날짜별 숫자만 올려요 (누가 눌렀는지는 저장하지 않아요). 보는 곳: /admin
import { NextResponse } from "next/server";
import { bumpStat, STAT_KEYS, type StatKey } from "@/lib/db";
import { allow, clientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const key = String((await req.json().catch(() => null))?.key ?? "") as StatKey;
  if (!STAT_KEYS.includes(key)) return NextResponse.json({ error: "모르는 기록이에요." }, { status: 400 });
  // 숫자를 마구 올리지 못하게 (한 반이 같은 와이파이로 열어도 넉넉하게)
  if (allow(`stat:${key}:${clientIp(req)}`, 60, 60_000)) await bumpStat(key);
  return new NextResponse(null, { status: 204 });
}
