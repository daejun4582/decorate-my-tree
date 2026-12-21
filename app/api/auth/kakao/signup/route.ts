// 카카오로 처음 온 사람: 아이디(트리 주소)와 닉네임만 정하면 가입 끝
import { NextResponse } from "next/server";
import { clearTicket, getUser, readTicket, setSession, USERNAME_RE } from "@/lib/auth";
import { createKakaoUser, updateMalang } from "@/lib/db";
import { PENDING_COOKIE } from "@/lib/kakao";

export async function POST(req: Request) {
  const t = await readTicket(PENDING_COOKIE);
  if (!t?.id) return NextResponse.json({ error: "시간이 지났어요. 카카오 로그인을 다시 눌러 주세요." }, { status: 401 });
  const body = ((await req.json().catch(() => null)) ?? {}) as { username?: unknown; nickname?: unknown; ref?: unknown };
  const username = String(body.username ?? "").trim().toLowerCase();
  const nickname = String(body.nickname ?? "").trim().slice(0, 12);
  if (!USERNAME_RE.test(username)) return NextResponse.json({ error: "아이디는 영어 소문자/숫자/_ 3~20자로 써주세요." }, { status: 400 });
  if (!nickname) return NextResponse.json({ error: "닉네임을 써주세요." }, { status: 400 });

  // 비밀번호는 없어요 (hash 가 빈칸이면 비밀번호 로그인이 안 돼요. 내 계정에서 나중에 만들 수 있어요)
  const r = await createKakaoUser({ username, nickname, salt: "", hash: "", createdAt: new Date().toISOString(), hasTree: false }, t.id);
  if (r === "username") return NextResponse.json({ error: "이미 있는 아이디예요. 다른 아이디로 해 주세요." }, { status: 409 });
  if (r === "kakao") return NextResponse.json({ error: "이미 가입한 카카오 계정이에요. 카카오 로그인을 다시 눌러 주세요." }, { status: 409 });

  const ref = String(body.ref ?? "").trim().toLowerCase();
  if (ref && ref !== username && USERNAME_RE.test(ref) && (await getUser(ref))) await updateMalang(username, { referredBy: ref }).catch(() => { /* 기록이 안 돼도 가입은 계속 */ });
  await clearTicket(PENDING_COOKIE);
  await setSession(username);
  return NextResponse.json({ ok: true, next: "/edit" });
}
