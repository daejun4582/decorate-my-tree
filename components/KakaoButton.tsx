// 카카오 로그인 버튼 (모양·글자는 카카오 디자인 가이드를 따라요)
// 다른 사이트로 나갔다 오는 주소라 <Link> 대신 <a> 를 써요 (미리 불러오면 안 돼요)
import type { KakaoMode } from "@/lib/kakao";

export default function KakaoButton({ mode = "login", label = "카카오 로그인" }: { mode?: KakaoMode; label?: string }) {
  return (
    <a className="kakao-btn" href={`/api/auth/kakao?mode=${mode}`}>
      <svg width="19" height="18" viewBox="0 0 18 17" aria-hidden><path fill="#000" d="M9 0C4.03 0 0 3.13 0 6.99c0 2.5 1.69 4.69 4.23 5.93l-.86 3.2c-.08.28.24.5.48.34l3.77-2.52c.45.05.91.07 1.38.07 4.97 0 9-3.13 9-7.02C18 3.13 13.97 0 9 0z" /></svg>
      {label}
    </a>
  );
}

/** 카카오에 다녀온 결과 안내 (?kakao=…) */
export const KAKAO_MSG: Record<string, string> = {
  cancel: "카카오 로그인을 취소했어요.",
  retry: "카카오 로그인이 안 됐어요. 한 번 더 눌러 주세요.",
  off: "지금은 카카오 로그인을 쓸 수 없어요.",
  nolink: "이 카카오 계정에 연결된 아이디가 없어요.",
  taken: "이미 다른 아이디에 연결된 카카오 계정이에요.",
};
