// 카카오 로그인 (REST API). 받는 건 카카오 회원번호와, 있으면 닉네임뿐이에요
// 환경 변수: KAKAO_REST_API_KEY, KAKAO_CLIENT_SECRET — 키가 없으면 카카오 버튼이 아예 안 보여요
// 문서: https://developers.kakao.com/docs/latest/ko/kakaologin/rest-api

/** 로컬에서 가짜 카카오 서버로 시험할 때만 (배포에선 무시해요) */
const MOCK = process.env.NODE_ENV !== "production" ? process.env.KAKAO_MOCK_URL : undefined;
const AUTH = MOCK ?? "https://kauth.kakao.com";
const API = MOCK ?? "https://kapi.kakao.com";

export type KakaoMode = "login" | "link" | "reset";
export const STATE_COOKIE = "kakao_state"; // 카카오에 다녀오는 동안 (10분)
export const PENDING_COOKIE = "kakao_pending"; // 인증은 됐고 아직 우리 아이디가 없을 때 (20분)
export const RESET_COOKIE = "kakao_reset"; // 카카오로 본인 확인 → 비밀번호 새로 정하기 (10분)

export const kakaoReady = () => !!process.env.KAKAO_REST_API_KEY;
export const kakaoRedirectUri = (req: Request) => `${new URL(req.url).origin}/api/auth/kakao/callback`;

export function kakaoAuthorizeUrl(req: Request, state: string) {
  const q = new URLSearchParams({ client_id: process.env.KAKAO_REST_API_KEY!, redirect_uri: kakaoRedirectUri(req), response_type: "code", state });
  return `${AUTH}/oauth/authorize?${q}`;
}

/** 인가 코드 → 카카오 회원번호·닉네임. 토큰은 저장하지 않고 바로 버려요 */
export async function kakaoProfile(req: Request, code: string): Promise<{ id: string; nickname: string }> {
  const body = new URLSearchParams({ grant_type: "authorization_code", client_id: process.env.KAKAO_REST_API_KEY!, redirect_uri: kakaoRedirectUri(req), code });
  if (process.env.KAKAO_CLIENT_SECRET) body.set("client_secret", process.env.KAKAO_CLIENT_SECRET);
  const t = await fetch(`${AUTH}/oauth/token`, { method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(8000) });
  const token = await t.json();
  if (!t.ok || !token.access_token) throw new Error(`카카오 토큰 실패 ${t.status} ${token.error_code ?? token.error ?? ""}`);
  const u = await fetch(`${API}/v2/user/me`, { headers: { Authorization: `Bearer ${token.access_token}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  const me = await u.json();
  const id = String(me.id ?? "");
  if (!u.ok || !/^\d{1,20}$/.test(id)) throw new Error(`카카오 회원 정보 실패 ${u.status}`);
  return { id, nickname: String(me.kakao_account?.profile?.nickname ?? "").slice(0, 12) };
}
