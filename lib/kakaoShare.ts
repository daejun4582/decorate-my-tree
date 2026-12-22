"use client";
// 카카오톡으로 바로 보내기 (카카오 공식 JavaScript SDK)
// NEXT_PUBLIC_KAKAO_JS_KEY 가 없으면 꺼져 있고, 공유창이 예전 방식(휴대폰 기본 공유창)으로 열려요. 켜는 법은 README
import { siteOrigin } from "./site";
const KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
const SRC = "https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js";
const SRI = "sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj";

type Sdk = { init(key: string): void; isInitialized(): boolean; Share: { sendDefault(o: unknown): unknown } };
const sdk = () => (window as unknown as { Kakao?: Sdk }).Kakao;

/** 공유창이 열릴 때 미리 불러와요 (버튼을 누르는 순간 바로 카톡이 열리게) */
export function loadKakao() {
  if (!KEY || sdk() || document.querySelector(`script[src="${SRC}"]`)) return;
  const s = document.createElement("script");
  s.src = SRC; s.integrity = SRI; s.crossOrigin = "anonymous"; s.async = true;
  s.onerror = () => s.remove(); // 다음에 열 때 다시 시도
  document.head.appendChild(s);
}

/** 카톡 친구 고르기 화면을 열어요. 아직 준비가 안 됐거나 실패하면 false */
export function sendKakao(p: { nickname: string; url: string }): boolean {
  const k = sdk();
  if (!KEY || !k) return false;
  try {
    if (!k.isInitialized()) k.init(KEY);
    const link = { mobileWebUrl: p.url, webUrl: p.url };
    k.Share.sendDefault({
      objectType: "feed",
      content: {
        title: `${p.nickname}의 트리에 편지를 달아 주세요 🎄`,
        description: "가입 없이 쓸 수 있고, 편지는 크리스마스에 열려요",
        imageUrl: `${siteOrigin()}/og.jpg`, imageWidth: 1200, imageHeight: 630, link,
      },
      buttons: [{ title: "💌 편지 달러 가기", link }],
    });
    return true;
  } catch { return false; }
}
