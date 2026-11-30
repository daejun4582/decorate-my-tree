"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Me = { username: string; nickname: string; hasTree: boolean } | null;

function useCountdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const xmas = new Date(`${now.getFullYear()}-12-25T00:00:00+09:00`).getTime();
      setLeft(Math.max(0, xmas - now.getTime()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  if (left === null) return null;
  const s = Math.floor(left / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}

export default function Home() {
  const [me, setMe] = useState<Me | undefined>(undefined);
  const cd = useCountdown();
  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((d) => setMe(d.user));
  }, []);

  return (
    <main className="hero">
      <img src="/logo.svg" alt="" width={88} height={88} className="hero-logo" />
      <div className="kicker">✨ 말랑산타와 함께하는 ✨</div>
      <h1>메리<br /><em><span className="tree-word">트리</span>스마스</em></h1>
      <div className="hero-sub">🎄 내 트리를 꾸며조! · 크리스마스 롤링페이퍼</div>
      <p>나만의 3D 트리를 꾸미고 링크를 친구에게 보내면, 친구들이 트리에 편지를 달아줘요.</p>

      {cd && (
        <div className="countdown" aria-label="크리스마스까지 남은 시간">
          <div><b>{cd.d}</b><small>일</small></div>
          <div><b>{String(cd.h).padStart(2, "0")}</b><small>시간</small></div>
          <div><b>{String(cd.m).padStart(2, "0")}</b><small>분</small></div>
          <div><b>{String(cd.s).padStart(2, "0")}</b><small>초</small></div>
        </div>
      )}

      {me === undefined ? null : me ? (
        <Link className="btn" href={me.hasTree ? `/tree/${me.username}` : "/edit"}>
          🎄 {me.nickname}의 트리 보러가기
        </Link>
      ) : (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <Link className="btn" href="/signup">🎄 내 트리 만들기</Link>
          <Link className="btn ghost" href="/login">로그인</Link>
        </div>
      )}
      <Link className="btn ghost" href="/friends">🔍 친구 트리 찾아서 편지 달기</Link>

      <div className="steps">
        <div><span className="num">🎨</span>회원가입하고<br />나만의 트리를 꾸며요</div>
        <div><span className="num">💌</span>친구들이 나를 찾아와<br />장식으로 편지를 달아요</div>
        <div><span className="num">🎁</span>달린 편지는<br />크리스마스에 열어봐요</div>
      </div>
    </main>
  );
}
