import { NextResponse } from "next/server";
import { getUser, checkPassword, setSession } from "@/lib/auth";
import { allow, clientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const { username, password } = await req.json().catch(() => ({}));
  const name = String(username ?? "").trim().toLowerCase();
  // 비밀번호 마구 대입하기 막기 (학교 와이파이는 IP가 같으니 아이디까지 묶어서 세요)
  if (!allow(`login:${name.slice(0, 20)}:${clientIp(req)}`, 15, 5 * 60_000))
    return NextResponse.json({ error: "너무 많이 시도했어요. 5분 뒤에 다시 해 주세요." }, { status: 429 });
  const user = name ? await getUser(name) : null;
  if (!user || !checkPassword(user, String(password ?? "")))
    return NextResponse.json({ error: "아이디 또는 비밀번호가 틀렸어요." }, { status: 401 });
  await setSession(name);
  // 첫 로그인(아직 트리 없음)이면 꾸미기 화면으로
  return NextResponse.json({ ok: true, next: user.hasTree ? `/tree/${name}` : "/edit" });
}
