"use client";
import Link from "next/link";
import { useState } from "react";

export default function AdminResetForm({ admin }: { admin: string }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm(`${username.trim().toLowerCase()} 의 비밀번호를 바꿀까요? (원래 비밀번호로는 더 이상 로그인할 수 없어요)`)) return;
    setBusy(true); setResult(null);
    const res = await fetch("/api/admin/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setResult({ ok: false, text: data.error ?? "문제가 생겼어요." });
    setResult({ ok: true, text: `✓ ${data.username}(${data.nickname}) 비밀번호를 바꿨어요. 새 비밀번호를 본인에게 알려 주세요.` });
    setPassword("");
  }

  return (
    <form className="card" onSubmit={submit} autoComplete="off">
      <h1>🔑 비밀번호 재설정</h1>
      <p className="sub">운영자 {admin} · 비밀번호를 잊은 회원에게 새 비밀번호를 정해 줘요. 트리·편지는 그대로예요.</p>
      <label className="field">
        <span>회원 아이디</span>
        <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoComplete="off" placeholder="daeun_235" required />
      </label>
      <label className="field">
        <span>새 비밀번호 (4자 이상)</span>
        <input className="input" type="text" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={4} required />
      </label>
      {result && <p className={result.ok ? "sub" : "error"} role="status">{result.text}</p>}
      <button className="btn block" disabled={busy}>{busy ? "바꾸는 중..." : "비밀번호 바꾸기"}</button>
      <p className="foot"><Link href="/">← 처음으로</Link></p>
    </form>
  );
}
