"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { QuestSteps } from "@/components/MalangQuest";
import KakaoButton, { KAKAO_MSG } from "@/components/KakaoButton";
import { hasGuestTree } from "@/lib/guestTree";
import { track } from "@/lib/track";

/** 친구 링크로 들어왔으면(말랑 비서가 기억해 둔 ?ref=) 가입할 때 같이 보내요 → 누가 데려왔는지 기록 */
export function malangRef(): string | undefined {
  try { const r = JSON.parse(localStorage.getItem("malangRef") ?? "null"); if (r && Date.now() - r.t < 7 * 864e5) return r.u; } catch { /* 없음 */ }
}

/** '답장 받을 트리 만들기'를 누르고 왔으면 답장해 줄 친구 이름 → 가입 화면에서도 왜 만드는지 이어서 보여 줘요 */
export function useReplyFrom(): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    try { const r = JSON.parse(localStorage.getItem("malangReply") ?? "null"); if (r?.n && Date.now() - r.t < 864e5) setName(String(r.n)); } catch { /* 없음 */ }
  }, []);
  return name;
}

export default function AuthForm({ mode, kakao, notice }: { mode: "login" | "signup"; kakao: boolean; notice?: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ username: "", nickname: "", password: "" });
  const [error, setError] = useState(KAKAO_MSG[notice ?? ""] ?? "");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const signup = mode === "signup";
  const replyFrom = useReplyFrom();
  const [drew, setDrew] = useState(false); // 가입 전에 꾸미다 왔어요
  useEffect(() => { track.act(signup ? "joinsignup" : "joinlogin"); setDrew(hasGuestTree()); }, [signup]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch(`/api/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, ...(signup ? { ref: malangRef() } : {}) }) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) ?? {};
    setBusy(false);
    if (!res?.ok) return setError(data.error ?? "연결이 잘 안 돼요. 다시 해 주세요.");
    router.push(data.next);
    router.refresh();
  }

  return (
    <main className="center">
      <form className="card" onSubmit={submit}>
        {signup && <QuestSteps done={0} />}
        <h1>{signup ? "🎄 회원가입" : "🎅 로그인"}</h1>
        <p className="sub">{drew ? (signup ? (replyFrom ? `가입하면 꾸민 트리가 저장되고, ${replyFrom}님에게 답장을 부탁해요!` : "가입하면 꾸민 트리가 그대로 저장돼요!") : "아직 트리가 없는 계정이면 꾸민 트리가 그대로 저장돼요!") : replyFrom ? `💌 ${replyFrom}님의 답장을 받을 트리를 만들어요` : signup ? "가입하면 바로 트리를 꾸밀 수 있어요!" : "다시 만나서 반가워요"}</p>
        {error && <p className="error" role="alert">{error}</p>}
        {kakao && <><KakaoButton /><div className="or">{signup ? "또는 아이디로 가입" : "또는 아이디로 로그인"}</div></>}
        <label className="field">
          <span>아이디 (영어 소문자, 숫자){signup && " — 트리 주소가 돼요"}</span>
          <input className="input" value={form.username} onChange={set("username")} autoComplete="username" autoCapitalize="none" placeholder="minsu_2026" required />
        </label>
        {signup && (
          <label className="field">
            <span>닉네임 (트리에 보이는 이름)</span>
            <input className="input" value={form.nickname} onChange={set("nickname")} maxLength={12} placeholder="민수" required />
          </label>
        )}
        <label className="field">
          <span>비밀번호{signup && " (4자 이상)"}</span>
          <input className="input" type="password" value={form.password} onChange={set("password")} autoComplete={signup ? "new-password" : "current-password"} required />
        </label>
        <button className="btn block" disabled={busy}>{busy ? "잠깐만요..." : signup ? (drew ? "가입하고 트리 저장하기" : "가입하고 트리 꾸미기") : "로그인"}</button>
        {signup && <p className="foot">가입하면 <Link href="/privacy">개인정보 안내</Link>에 적힌 정보가 저장돼요.</p>}
        <p className="foot">
          {signup ? <>이미 계정이 있나요? <Link href="/login">로그인</Link></> : <><Link href="/forgot">비밀번호를 잊었어요</Link> · <Link href="/signup">회원가입</Link></>}
        </p>
      </form>
    </main>
  );
}
