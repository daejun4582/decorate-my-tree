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
    setMsg({ ok: true, text: "✓ 비밀번호를 저장했어요. 다른 기기의 로그인은 풀렸어요." });
    router.refresh();
  }
  const [leave, setLeave] = useState({ username: "", password: "" });
  const [leaveError, setLeaveError] = useState("");
  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm("정말 탈퇴할까요? 트리와 받은 편지가 모두 지워지고 되돌릴 수 없어요.")) return;
    setBusy(true); setLeaveError("");
    const res = await fetch("/api/account", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(leave) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) ?? {};
    setBusy(false);
    if (!res?.ok) return setLeaveError(data.error ?? "연결이 잘 안 돼요. 다시 해 주세요.");
    try { localStorage.removeItem(`treeDraft:${username}`); } catch { /* 괜찮아요 */ }
    location.href = "/";
  }
  async function logout() {
    const res = await fetch("/api/logout", { method: "POST" }).catch(() => null);
    if (!res?.ok) return setMsg({ ok: false, text: "로그아웃하지 못했어요. 다시 해 주세요." });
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
        <details className="help leave">
          <summary>회원 탈퇴</summary>
          <form onSubmit={deleteAccount}>
            <p className="note">내 트리, 받은 편지, 친구 목록, 말랑이 기록이 모두 지워지고 되돌릴 수 없어요. 친구 트리에 달아 준 편지는 그대로 남아요.</p>
            <label className="field">
              <span>확인을 위해 내 아이디({username})를 써 주세요</span>
              <input className="input" value={leave.username} onChange={(e) => setLeave({ ...leave, username: e.target.value })} autoComplete="off" autoCapitalize="none" required />
            </label>
            {hasPassword && (
              <label className="field">
                <span>비밀번호</span>
                <input className="input" type="password" value={leave.password} onChange={(e) => setLeave({ ...leave, password: e.target.value })} autoComplete="current-password" required />
              </label>
            )}
            {leaveError && <p className="error" role="alert">{leaveError}</p>}
            <button className="btn ghost block" disabled={busy}>탈퇴하기</button>
          </form>
        </details>
        <p className="foot">
          <Link href={hasTree ? `/tree/${username}` : "/edit"}>← 내 트리로</Link>
          <button type="button" className="linkish" onClick={logout}>로그아웃</button>
          <Link href="/privacy" style={{ marginLeft: 14 }}>개인정보 안내</Link>
        </p>
      </div>
    </main>
  );
}
