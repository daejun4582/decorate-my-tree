"use client";
// 친구 트리 찾기
// - 위: ⭐ 내 친구 / 💌 편지를 써 준 트리 (로그인) + 🕘 최근에 본 트리 (이 브라우저)
// - 아래: 친구 아이디를 정확히 입력하고 엔터 → 그 친구만 나와요 (전체 목록은 없어요)
import Link from "next/link";
import { useEffect, useState } from "react";
import { readRecent, type RecentTree } from "@/lib/recent";

type Friend = { username: string; nickname: string; saved: boolean; wrote: boolean; hasTree: boolean };

function TreeRow({ u, badge }: { u: { username: string; nickname: string }; badge?: string }) {
  return (
    <li>
      <Link href={`/tree/${u.username}`}>
        <span className="tree-ico">🎄</span>
        <span><b>{u.nickname}</b><small>@{u.username}{badge ? ` · ${badge}` : ""}</small></span>
        <span className="go">보러 가기 →</span>
      </Link>
    </li>
  );
}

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
  const [friends, setFriends] = useState<Friend[] | null>(null); // null = 로그인 안 함 / 불러오는 중
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [home, setHome] = useState<string | null>(null); // 로그인했으면 내 트리로 돌아가요
  const [recent, setRecent] = useState<RecentTree[]>([]);

  useEffect(() => {
    setRecent(readRecent());
    fetch("/api/me").then((r) => r.json()).then((d) => d.user && setHome(d.user.hasTree ? `/tree/${d.user.username}` : "/edit")).catch(() => {});
    fetch("/api/friends", { cache: "no-store" })
      .then(async (r) => {
        setLoggedIn(r.ok);
        if (r.ok) setFriends((await r.json()).friends);
      })
      .catch(() => setLoggedIn(false));
  }, []);

  const saved = (friends ?? []).filter((f) => f.saved);
  const wrote = (friends ?? []).filter((f) => !f.saved && f.wrote);
  const known = new Set((friends ?? []).map((f) => f.username));
  const recentOnly = recent.filter((r) => !known.has(r.username));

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
      <Link href={home ?? "/"} className="back">← {home ? "내 트리" : "처음으로"}</Link>
      <h1>🔍 친구 트리 찾기</h1>
      <p className="sub">친구 트리에 들어가서 ⭐ 를 누르면 여기에 저장돼요. 편지를 써 준 트리도 자동으로 모여요 💌</p>

      {saved.length > 0 && (
        <section className="friend-sec">
          <h2>⭐ 내 친구 <small>{saved.length}</small></h2>
          <ul className="friend-list">{saved.map((f) => <TreeRow key={f.username} u={f} badge={f.wrote ? "편지 씀" : undefined} />)}</ul>
        </section>
      )}
      {wrote.length > 0 && (
        <section className="friend-sec">
          <h2>💌 편지를 써 준 트리 <small>{wrote.length}</small></h2>
          <ul className="friend-list">{wrote.map((f) => <TreeRow key={f.username} u={f} />)}</ul>
        </section>
      )}
      {recentOnly.length > 0 && (
        <section className="friend-sec">
          <h2>🕘 최근에 본 트리 <small>{recentOnly.length}</small></h2>
          <ul className="friend-list">{recentOnly.slice(0, 8).map((r) => <TreeRow key={r.username} u={r} />)}</ul>
        </section>
      )}
      {loggedIn === false && (
        <p className="note-box">🙂 <Link href="/login">로그인</Link>하면 친구를 저장하고, 편지를 써 준 트리가 자동으로 모여요.</p>
      )}
      {loggedIn && !saved.length && !wrote.length && !recentOnly.length && (
        <p className="note-box">아직 저장한 친구가 없어요. 아래에서 친구 아이디로 찾아보세요!</p>
      )}

      <h2 className="search-title">🔎 아이디로 찾기</h2>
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
                <span className="go">보러 가기 →</span>
              </Link>
            </li>
          </ul>
        )}
      </div>
    </main>
  );
}
