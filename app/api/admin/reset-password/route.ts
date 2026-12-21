// 운영자 전용: 비밀번호를 잊은 회원의 비밀번호를 새로 정해 주기
// 운영자 = 환경 변수 ADMIN_USERS 에 적힌 아이디로 로그인한 사람만
// (비밀번호는 scrypt 해시라 원래 것은 알 수 없어요. 새로 정하는 것만 돼요. 트리·편지는 그대로)
import { NextResponse } from "next/server";
import { currentUsername, hashPassword, isAdmin, passwordProblem, setSession, USERNAME_RE } from "@/lib/auth";
import { setUserPassword } from "@/lib/db";
import { allow, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const me = await currentUsername();
  if (!isAdmin(me)) return NextResponse.json({ error: "운영자만 쓸 수 있어요." }, { status: 403 });
  if (!allow(`admin-reset:${me}:${clientIp(req)}`, 20, 60_000))
    return NextResponse.json({ error: "너무 많이 했어요. 잠시 뒤에 다시 해 주세요." }, { status: 429 });

  const body = ((await req.json().catch(() => null)) ?? {}) as { username?: unknown; password?: unknown };
  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!USERNAME_RE.test(username)) return NextResponse.json({ error: "아이디는 영어 소문자/숫자/_ 3~20자예요." }, { status: 400 });
  const bad = passwordProblem(password);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });

  const { salt, hash } = hashPassword(password);
  const nickname = await setUserPassword(username, salt, hash);
  if (!nickname) return NextResponse.json({ error: `${username} 회원이 없어요.` }, { status: 404 });
  if (username === me) await setSession(username); // 내 비밀번호면 지금 로그인은 그대로
  console.log(`[admin] ${me} 가 ${username} 비밀번호를 재설정했어요`);
  return NextResponse.json({ ok: true, username, nickname });
}
