// 카카오에서 돌아오는 곳
import { NextResponse } from "next/server";
import { clearTicket, currentUsername, getUser, readTicket, setSession, setTicket } from "@/lib/auth";
import { linkKakao, userByKakao } from "@/lib/db";
import { kakaoProfile, kakaoReady, PENDING_COOKIE, RESET_COOKIE, STATE_COOKIE } from "@/lib/kakao";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const go = (path: string) => NextResponse.redirect(new URL(path, req.url));
  const ticket = await readTicket(STATE_COOKIE);
  await clearTicket(STATE_COOKIE);
  const mode = ticket?.mode ?? "login";
  const back = mode === "link" ? "/account" : mode === "reset" ? "/forgot" : "/login";
  if (!kakaoReady()) return go(`${back}?kakao=off`);
  if (q.get("error")) return go(`${back}?kakao=cancel`); // 사용자가 취소했어요
  const code = q.get("code");
  if (!ticket || !code || q.get("state") !== ticket.state) return go(`${back}?kakao=retry`);

  let who: { id: string; nickname: string };
  try { who = await kakaoProfile(req, code); } catch (e) {
    console.error("[kakao]", e instanceof Error ? e.message : e);
    return go(`${back}?kakao=retry`);
  }

  if (mode === "link") {
    const me = await currentUsername();
    if (!me || me !== ticket.user || !(await getUser(me))) return go("/login");
    return go((await linkKakao(who.id, me)) ? "/account?kakao=linked" : "/account?kakao=taken");
  }

  const linked = await userByKakao(who.id);
  const user = linked ? await getUser(linked) : null;
  if (!user) {
    if (mode === "reset") return go("/forgot?kakao=nolink");
    await setTicket(PENDING_COOKIE, { id: who.id, nickname: who.nickname }, 20);
    return go("/welcome");
  }
  await setSession(user.username);
  if (mode === "reset") {
    await setTicket(RESET_COOKIE, { user: user.username }, 10);
    return go("/account?kakao=reset");
  }
  return go(user.hasTree ? `/tree/${user.username}` : "/edit");
}
