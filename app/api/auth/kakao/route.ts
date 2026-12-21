// 카카오로 보내기 — ?mode=login(로그인·가입) / link(내 계정에 연결) / reset(비밀번호 찾기)
import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { currentUsername, setTicket } from "@/lib/auth";
import { kakaoAuthorizeUrl, kakaoReady, STATE_COOKIE, type KakaoMode } from "@/lib/kakao";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!kakaoReady()) return NextResponse.redirect(new URL("/login?kakao=off", req.url));
  const m = new URL(req.url).searchParams.get("mode");
  const mode: KakaoMode = m === "link" || m === "reset" ? m : "login";
  const me = await currentUsername();
  if (mode === "link" && !me) return NextResponse.redirect(new URL("/login", req.url));
  const state = randomBytes(24).toString("base64url");
  // 연결은 '누가 눌렀는지'도 기억해요 (다녀오는 사이 다른 아이디로 바뀌면 멈춰요)
  await setTicket(STATE_COOKIE, { state, mode, user: mode === "link" ? me! : "" }, 10);
  return NextResponse.redirect(kakaoAuthorizeUrl(req, state));
}
