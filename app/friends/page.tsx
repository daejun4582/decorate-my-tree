"use client";
// 친구 트리 찾기 — 친구 아이디를 정확히 입력하고 엔터를 치면 그 친구만 나와요
import Link from "next/link";
import { useState } from "react";

type U = { username: string; nickname: string };
type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "found"; user: U }
  | { kind: "none"; name: string }
  | { kind: "error"; message: string };

// 서버(lib/auth.ts)의 USERNAME_RE 와 같은 규칙
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export default function FriendsPage() {
  const [q, setQ] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (state.kind === "loading") return;
    const name = q.trim().toLowerCase();
    if (!USERNAME_RE.test(name))
      return setState({ kind: "error", message: "아이디는 영어 소문자/숫자/_ 3~20자예요." });

    setState({ kind: "loading" });
    try {
      const res = await fetch(`/api/users?username=${encodeURIComponent(name)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setState({ kind: "error", message: String(data.error ?? "문제가 생겼어요.") });
      const u = data.user;
      if (u && typeof u.username === "string" && USERNAME_RE.test(u.username))
        setState({ kind: "found", user: { username: u.username, nickname: String(u.nickname ?? "") } });
      else setState({ kind: "none", name });
    } catch {
      setState({ kind: "error", message: "연결이 잘 안 돼요. 다시 해주세요." });
    }
  }

  return (
    <main className="friends">
      <Link href="/" className="back">← 처음으로</Link>
      <h1>🔍 친구 트리 찾기</h1>
      <p className="sub">친구 아이디를 끝까지 정확히 쓰고 엔터를 누르면 트리에 편지를 달 수 있어요 💌</p>
      <form className="search-form" onSubmit={search}>
        <input
          className="input search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="친구 아이디 (예: minsu_01)"
          maxLength={20}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          aria-label="친구 아이디"
          autoFocus
        />
        <button className="btn" type="submit" disabled={state.kind === "loading"}>찾기</button>
      </form>
      <div aria-live="polite">
        {state.kind === "loading" && <p className="sub">찾는 중... 🎄</p>}
        {state.kind === "error" && <p className="error">{state.message}</p>}
        {state.kind === "none" && <p className="sub">@{state.name} 아이디로 만든 트리가 없어요 🥲 아이디를 다시 확인해 보세요.</p>}
        {state.kind === "found" && (
          <ul className="friend-list">
            <li>
              <Link href={`/tree/${state.user.username}`}>
                <span className="tree-ico">🎄</span>
                <span><b>{state.user.nickname}</b><small>@{state.user.username}</small></span>
                <span className="go">편지 달기 →</span>
              </Link>
            </li>
          </ul>
        )}
      </div>
    </main>
  );
}
