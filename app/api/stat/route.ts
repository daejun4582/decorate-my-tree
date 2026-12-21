// 횟수 세기 — 날짜별 숫자만 올려요 (누가 했는지는 저장하지 않아요). 보는 곳: /admin
// { key: "share" } 링크 공유 / { add: { "sec:tree": 12, ... } } 관심·체류시간 (lib/track.ts)
import { NextResponse } from "next/server";
import { isAdmin, sessionName } from "@/lib/auth";
import { bumpStats, STAT_KEYS, type StatKey } from "@/lib/db";
import { allow, clientIp } from "@/lib/rate-limit";
import { VISIT_LIMITS } from "@/lib/visitKeys";

const done = () => new NextResponse(null, { status: 204 });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const ip = clientIp(req);
  if (body?.add && typeof body.add === "object") {
    const add: Record<string, number> = {};
    for (const [k, max] of Object.entries(VISIT_LIMITS)) {
      const n = Math.floor(Number(body.add[k]));
      if (n > 0) add[k] = Math.min(n, max);
    }
    // 운영자가 구경한 건 빼요. 숫자를 마구 올리지도 못하게 (한 반이 같은 와이파이로 써도 넉넉하게)
    if (Object.keys(add).length && !isAdmin(await sessionName()) && allow(`visit:${ip}`, 240, 60_000)) await bumpStats(add);
    return done();
  }
  const key = String(body?.key ?? "") as StatKey;
  if (!STAT_KEYS.includes(key)) return NextResponse.json({ error: "모르는 기록이에요." }, { status: 400 });
  if (allow(`stat:${key}:${ip}`, 60, 60_000)) await bumpStats({ [key]: 1 });
  return done();
}
