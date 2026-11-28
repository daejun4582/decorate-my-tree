import { NextResponse } from "next/server";
import { hashPassword, setSession, assertSessionReady, USERNAME_RE } from "@/lib/auth";
import { createUser } from "@/lib/db";

export async function POST(req: Request) {
  const { username, nickname, password } = await req.json().catch(() => ({}));
  const name = String(username ?? "").trim().toLowerCase();
  const nick = String(nickname ?? "").trim().slice(0, 12);
  const pw = String(password ?? "");

  if (!USERNAME_RE.test(name))
    return NextResponse.json({ error: "아이디는 영어 소문자/숫자/_ 3~20자로 써주세요." }, { status: 400 });
  if (!nick) return NextResponse.json({ error: "닉네임을 써주세요." }, { status: 400 });
  if (pw.length < 4) return NextResponse.json({ error: "비밀번호는 4자 이상!" }, { status: 400 });

  assertSessionReady(); // 쿠키를 못 만드는 상태면 계정도 만들지 않아요
  const created = await createUser({ username: name, nickname: nick, ...hashPassword(pw), createdAt: new Date().toISOString(), hasTree: false });
  if (!created) return NextResponse.json({ error: "이미 있는 아이디예요." }, { status: 409 });
  await setSession(name);
  return NextResponse.json({ ok: true, next: "/edit" });
}
