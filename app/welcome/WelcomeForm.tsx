"use client";
import { QuestSteps } from "@/components/MalangQuest";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "@/lib/track";
import { malangRef, useReplyFrom } from "@/components/AuthForm";

export default function WelcomeForm({ nickname }: { nickname: string }) {
  const router = useRouter();
  const [old, setOld] = useState(false); // 예전에 만든 아이디가 있어요
  const [form, setForm] = useState({ username: "", nickname, password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const replyFrom = useReplyFrom();
  useEffect(() => { track.act("joinwelcome"); }, []);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const body = old ? { username: form.username, password: form.password } : { username: form.username, nickname: form.nickname, ref: malangRef() };
    const res = await fetch(`/api/auth/kakao/${old ? "connect" : "signup"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setError(data.error ?? "문제가 생겼어요. 다시 해 주세요.");
    router.push(data.next); router.refresh();
  }

  return (
    <main className="center">
      <form className="card" onSubmit={submit}>
        {!old && <QuestSteps done={0} />}
        <h1>{old ? "🔗 예전 아이디 연결" : "🎄 거의 다 됐어요!"}</h1>
        <p className="sub">{old ? "한 번만 확인하면 다음부터 카카오로 들어와요" : replyFrom ? `아이디만 정하면 ${replyFrom}님의 답장을 받을 트리를 꾸밀 수 있어요` : "트리 주소로 쓸 아이디만 정하면 끝이에요"}</p>
        <label className="field">
          <span>{old ? "아이디" : "아이디 (영어 소문자, 숫자) — 트리 주소가 돼요"}</span>
          <input className="input" value={form.username} onChange={set("username")} autoComplete="username" autoCapitalize="none" placeholder={old ? "" : "minsu_2026"} required />
        </label>
        {old ? (
          <label className="field">
            <span>비밀번호</span>
            <input className="input" type="password" value={form.password} onChange={set("password")} autoComplete="current-password" required />
          </label>
        ) : (
          <label className="field">
            <span>닉네임 (트리에 보이는 이름)</span>
            <input className="input" value={form.nickname} onChange={set("nickname")} maxLength={12} placeholder="민수" required />
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn block" disabled={busy}>{busy ? "잠깐만요..." : old ? "연결하고 로그인" : "트리 꾸미러 가기"}</button>
        {!old && <p className="foot">가입하면 <a href="/privacy" target="_blank">개인정보 안내</a>에 적힌 정보가 저장돼요.</p>}
        <p className="foot">
          <button type="button" className="linkish" style={{ margin: 0 }} onClick={() => { setOld(!old); setError(""); }}>{old ? "← 처음이에요" : "예전에 만든 아이디가 있어요"}</button>
        </p>
      </form>
    </main>
  );
}
