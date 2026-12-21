// 비밀번호 찾기 — 카카오로 본인 확인하고 새 비밀번호를 정해요
import Link from "next/link";
import type { Metadata } from "next";
import KakaoButton, { KAKAO_MSG } from "@/components/KakaoButton";
import { kakaoReady } from "@/lib/kakao";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "비밀번호 찾기" };

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ kakao?: string }> }) {
  const notice = KAKAO_MSG[(await searchParams).kakao ?? ""], on = kakaoReady();
  return (
    <main className="center">
      <div className="card">
        <h1>🔑 비밀번호 찾기</h1>
        {on && <p className="sub">연결해 둔 카카오로 인증하면 바로 새 비밀번호를 정할 수 있어요</p>}
        {notice && <p className="error" role="alert">{notice}</p>}
        {on && <KakaoButton mode="reset" />}
        <div className="note" style={{ marginTop: 16, marginBottom: 0 }}>
          {on && <><b>카카오를 연결한 적이 없나요?</b><br /></>}
          운영자에게 아이디를 알려 주면 새 비밀번호를 정해 줘요. 트리와 편지는 그대로 있어요.
        </div>
        <p className="foot"><Link href="/login">← 로그인으로</Link></p>
      </div>
    </main>
  );
}
