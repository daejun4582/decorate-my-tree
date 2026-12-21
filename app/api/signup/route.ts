import { NextResponse } from "next/server";
import { hashPassword, passwordProblem, setSession, assertSessionReady, USERNAME_RE } from "@/lib/auth";
import { createUser, getUser, updateMalang } from "@/lib/db";

export async function POST(req: Request) {
  const { username, nickname, password, ref } = await req.json().catch(() => ({}));
  const name = String(username ?? "").trim().toLowerCase();
  const nick = String(nickname ?? "").trim().slice(0, 12);
  const pw = String(password ?? "");

  if (!USERNAME_RE.test(name))
    return NextResponse.json({ error: "아이디는 영어 소문자/숫자/_ 3~20자로 써주세요." }, { status: 400 });
  if (!nick) return NextResponse.json({ error: "닉네임을 써주세요." }, { status: 400 });
  const bad = passwordProblem(pw);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });

  assertSessionReady(); // 쿠키를 못 만드는 상태면 계정도 만들지 않아요
  const created = await createUser({ username: name, nickname: nick, ...hashPassword(pw), createdAt: new Date().toISOString(), hasTree: false });
  if (!created) return NextResponse.json({ error: "이미 있는 아이디예요." }, { status: 409 });
  // 친구 링크(?ref=)로 들어와 가입했으면 기록해요 → 데려온 친구의 '친구 데려오기' 미션
  const refName = String(ref ?? "").trim().toLowerCase();
  if (refName && refName !== name && USERNAME_RE.test(refName) && (await getUser(refName))) {
    await updateMalang(name, { referredBy: refName }).catch(() => { /* 기록이 안 돼도 가입은 계속 */ });
  }
  await setSession(name);
  return NextResponse.json({ ok: true, next: "/edit" });
}
