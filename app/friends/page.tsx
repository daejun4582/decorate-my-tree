"use client";
// 친구 트리 찾기 — 친구를 찾아 들어가서 편지(장식)를 달아요
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type U = { username: string; nickname: string };

export default function FriendsPage() {
  const [users, setUsers] = useState<U[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    fetch("/api/users").then((r) => r.json()).then((d) => setUsers(d.users));
  }, []);
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (users ?? []).filter((u) => !k || u.nickname.toLowerCase().includes(k) || u.username.includes(k));
  }, [users, q]);

  return (
    <main className="friends">
      <Link href="/" className="back">← 처음으로</Link>
      <h1>🔍 친구 트리 찾기</h1>
      <p className="sub">친구 이름을 찾아서 들어가면 트리에 편지를 달 수 있어요 💌</p>
      <input className="input search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름이나 아이디로 찾기" autoFocus />
      {users === null ? (
        <p className="sub">불러오는 중... 🎄</p>
      ) : list.length === 0 ? (
        <p className="sub">{users.length ? "그런 친구가 없어요 🥲" : "아직 트리를 만든 친구가 없어요"}</p>
      ) : (
        <ul className="friend-list">
          {list.map((u) => (
            <li key={u.username}>
              <Link href={`/tree/${u.username}`}>
                <span className="tree-ico">🎄</span>
                <span><b>{u.nickname}</b><small>@{u.username}</small></span>
                <span className="go">편지 달기 →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
