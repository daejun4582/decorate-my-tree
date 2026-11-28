import { NextResponse } from "next/server";
import { getUser, checkPassword, setSession } from "@/lib/auth";

export async function POST(req: Request) {
  const { username, password } = await req.json().catch(() => ({}));
  const name = String(username ?? "").trim().toLowerCase();
  const user = name ? await getUser(name) : null;
  if (!user || !checkPassword(user, String(password ?? "")))
    return NextResponse.json({ error: "아이디 또는 비밀번호가 틀렸어요." }, { status: 401 });
  await setSession(name);
  // 첫 로그인(아직 트리 없음)이면 꾸미기 화면으로
  return NextResponse.json({ ok: true, next: user.hasTree ? `/tree/${name}` : "/edit" });
}
