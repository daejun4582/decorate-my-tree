// 비밀번호 바꾸기 (로그인한 본인)
// 확인 방법: 지금 비밀번호, 또는 방금 카카오로 인증했다는 쿠키(비밀번호 찾기, 10분)
import { NextResponse } from "next/server";
import { checkPassword, clearTicket, currentUser, hashPassword, passwordProblem, readTicket, setSession } from "@/lib/auth";
import { setUserPassword } from "@/lib/db";
import { RESET_COOKIE } from "@/lib/kakao";
import { allow, clientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  if (!allow(`account:${user.username}:${clientIp(req)}`, 10, 10 * 60_000))
    return NextResponse.json({ error: "너무 많이 시도했어요. 10분 뒤에 다시 해 주세요." }, { status: 429 });
  const body = ((await req.json().catch(() => null)) ?? {}) as { current?: unknown; password?: unknown };
  const verified = (await readTicket(RESET_COOKIE))?.user === user.username;
  if (!verified && !checkPassword(user, String(body.current ?? "")))
    return NextResponse.json({ error: user.hash ? "지금 비밀번호가 틀렸어요." : "카카오로 먼저 인증해 주세요." }, { status: 403 });
  const password = String(body.password ?? "");
  const bad = passwordProblem(password);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const { salt, hash } = hashPassword(password);
  await setUserPassword(user.username, salt, hash);
  await setSession(user.username); // 다른 기기는 로그인이 풀리고, 지금 이 기기는 그대로 써요
  if (verified) await clearTicket(RESET_COOKIE);
  return NextResponse.json({ ok: true });
}
