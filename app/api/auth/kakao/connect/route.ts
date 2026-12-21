// 카카오로 왔는데 예전에 만든 아이디가 있는 사람: 아이디·비밀번호를 한 번 확인하고 연결
import { NextResponse } from "next/server";
import { checkPassword, clearTicket, getUser, readTicket, setSession } from "@/lib/auth";
import { linkKakao } from "@/lib/db";
import { PENDING_COOKIE } from "@/lib/kakao";
import { allow, clientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const t = await readTicket(PENDING_COOKIE);
  if (!t?.id) return NextResponse.json({ error: "시간이 지났어요. 카카오 로그인을 다시 눌러 주세요." }, { status: 401 });
  const body = ((await req.json().catch(() => null)) ?? {}) as { username?: unknown; password?: unknown };
  const username = String(body.username ?? "").trim().toLowerCase();
  if (!allow(`login:${username.slice(0, 20)}:${clientIp(req)}`, 15, 5 * 60_000))
    return NextResponse.json({ error: "너무 많이 시도했어요. 5분 뒤에 다시 해 주세요." }, { status: 429 });
  const user = await getUser(username);
  if (!user || !checkPassword(user, String(body.password ?? ""))) return NextResponse.json({ error: "아이디 또는 비밀번호가 틀렸어요." }, { status: 401 });
  if (!(await linkKakao(t.id, user.username))) return NextResponse.json({ error: "이 아이디에는 이미 다른 카카오가 연결돼 있어요." }, { status: 409 });
  await clearTicket(PENDING_COOKIE);
  await setSession(user.username);
  return NextResponse.json({ ok: true, next: user.hasTree ? `/tree/${user.username}` : "/edit" });
}
