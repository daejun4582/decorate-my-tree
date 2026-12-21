"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import KakaoButton, { KAKAO_MSG } from "@/components/KakaoButton";

type Props = {
  username: string; nickname: string; hasTree: boolean; hasPassword: boolean;
  kakao: boolean; linked: boolean; notice?: string;
  /** 방금 카카오로 인증했어요 → 지금 비밀번호 없이 새로 정할 수 있어요 */
  verified: boolean;
};

export default function AccountForms({ username, nickname, hasTree, hasPassword, kakao, linked, notice, verified }: Props) {
  const router = useRouter();
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.next !== pw.again) return setMsg({ ok: false, text: "새 비밀번호 두 개가 서로 달라요." });
    setBusy(true); setMsg(null);
    const res = await fetch("/api/account/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current: pw.current, password: pw.next }) }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setMsg({ ok: false, text: data.error ?? "문제가 생겼어요. 다시 해 주세요." });
    setPw({ current: "", next: "", again: "" });
    setMsg({ ok: true, text: "✓ 비밀번호를 저장했어요. 다음부터 새 비밀번호로 로그인해요." });
    router.refresh();
  }
  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.push("/"); router.refresh();
  }

  const kakaoSection = kakao && (
    <section>
      <h2>💬 카카오</h2>
      {notice === "linked" && <p className="ok" role="status">✓ 카카오를 연결했어요!</p>}
      {KAKAO_MSG[notice ?? ""] && <p className="error" role="alert">{KAKAO_MSG[notice ?? ""]}</p>}
      {linked
        ? <p className="note" style={{ margin: 0 }}>연결돼 있어요. 카카오로 로그인할 수 있고, 비밀번호를 잊어도 카카오로 다시 정할 수 있어요.</p>
        : <><p className="note">연결해 두면 카카오로 바로 로그인하고, 비밀번호를 잊어도 혼자 다시 정할 수 있어요.</p><KakaoButton mode="link" /></>}
    </section>
  );
  const needKakao = !hasPassword && !verified; // 카카오로만 가입 → 한 번 더 인증해야 비밀번호를 만들 수 있어요
  const passwordSection = (
    <section>
      <h2>🔒 {verified ? "새 비밀번호 정하기" : hasPassword ? "비밀번호 바꾸기" : "비밀번호 만들기"}</h2>
      {msg && <p className={msg.ok ? "ok" : "error"} role="status">{msg.text}</p>}
      {needKakao ? (
        <><p className="note">카카오로 로그인하니 없어도 괜찮아요. 아이디로도 로그인하고 싶으면 카카오로 한 번 더 인증하고 만들 수 있어요.</p>
          {kakao && <a className="btn ghost block" href="/api/auth/kakao?mode=reset">카카오로 인증하고 만들기</a>}</>
      ) : (
        <form onSubmit={changePassword}>
          <input type="text" hidden autoComplete="username" value={username} readOnly />
          {verified ? <p className="note">✓ 카카오로 확인했어요. 새 비밀번호만 정하면 돼요.</p> : (
            <label className="field">
              <span>지금 비밀번호</span>
              <input className="input" type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required />
            </label>
          )}
          <label className="field">
            <span>새 비밀번호 (4자 이상)</span>
            <input className="input" type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" minLength={4} required />
          </label>
          <label className="field">
            <span>새 비밀번호 한 번 더</span>
            <input className="input" type="password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} autoComplete="new-password" minLength={4} required />
          </label>
          <button className="btn block" disabled={busy}>{busy ? "잠깐만요..." : "비밀번호 저장"}</button>
          {kakao && linked && !verified && <p className="foot"><a href="/api/auth/kakao?mode=reset">지금 비밀번호를 잊었어요</a></p>}
        </form>
      )}
    </section>
  );

  return (
    <main className="center">
      <div className="card account">
        <h1>👤 내 계정</h1>
        <p className="sub">{nickname} · 아이디 {username}</p>
        {verified ? <>{passwordSection}{kakaoSection}</> : <>{kakaoSection}{passwordSection}</>}
        <p className="foot">
          <Link href={hasTree ? `/tree/${username}` : "/edit"}>← 내 트리로</Link>
          <button type="button" className="linkish" onClick={logout}>로그아웃</button>
        </p>
      </div>
    </main>
  );
}
