"use client";
// 첫 화면 (랜딩) — 트리를 먼저 크게 보여 주고, 아래에서 어떻게 쓰는지 그림으로 설명해요
// 그림은 public/landing/ 에 있어요 (실제 트리 화면을 찍은 것)
import Link from "next/link";
import { useEffect, useState } from "react";
import { MALANG_FRIENDS, malangArt } from "@/lib/malang";
import { openDate } from "@/lib/types";

type Me = { username: string; nickname: string; hasTree: boolean } | null;

const TREES = [
  { id: "strawberry", name: "딸기우유", color: "#f59bb5" },
  { id: "lemon", name: "레몬", color: "#f5d76e" },
  { id: "sky", name: "하늘", color: "#8fc1f0" },
  { id: "macaron", name: "마카롱", color: "linear-gradient(#d9c9f5, #9fe8c8 45%, #f0cb7c 65%, #f59bb5)" },
  { id: "aurora", name: "오로라", color: "linear-gradient(#ecd5e4, #d6cdf0 40%, #a9cfe6 65%, #6fe0cf)" },
];

/** 크리스마스까지 남은 시간 (1초마다) */
function useCountdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, openDate().getTime() - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return left;
}
const two = (n: number) => String(n).padStart(2, "0");
function countText(left: number | null) {
  if (left === null) return "크리스마스까지";
  if (left === 0) return "메리 크리스마스! 편지가 열렸어요";
  const s = Math.floor(left / 1000), d = Math.floor(s / 86400);
  return `크리스마스까지 ${d ? `${d}일 ` : ""}${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

export default function Home() {
  const [me, setMe] = useState<Me>(null);
  const [pick, setPick] = useState(TREES[0]);
  const left = useCountdown();
  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((d) => setMe(d.user)).catch(() => {});
  }, []);

  const cta = me
    ? <Link className="btn ld-cta" href={me.hasTree ? `/tree/${me.username}` : "/edit"}>🎄 {me.hasTree ? "내 트리 보러 가기" : "내 트리 꾸미기"}</Link>
    : <Link className="btn ld-cta" href="/edit">🎄 내 트리 만들기</Link>; // 가입은 다 꾸미고 저장할 때

  return (
    <main className="landing">
      <section className="ld-hero">
        <picture>
          <source media="(min-width: 800px)" srcSet="/landing/hero-wide.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ld-bg" src="/landing/hero-tall.webp" alt="편지 장식이 달린 민트색 3D 크리스마스 트리" fetchPriority="high" />
        </picture>
        <div className="ld-snow" aria-hidden />
        <div className="ld-copy">
          <span className="ld-count">{countText(left)}</span>
          <h1>메리 <span className="t">트리</span><span className="s">스마스</span></h1>
          <p>내 트리를 꾸미고 링크를 보내면,<br />친구들이 편지를 장식으로 달아 줘요</p>
        </div>
        <div className="ld-actions">
          {cta}
          <nav>
            {!me && <Link href="/login">로그인</Link>}
            <Link href="/friends">친구 트리에 편지 쓰기</Link>
          </nav>
        </div>
      </section>

      <section className="ld-sec">
        <h2>편지는 이렇게 도착해요</h2>
        <ol className="ld-how">
          <li>
            <div className="ld-pic trio" aria-hidden>
              {["sky", "strawberry", "lemon"].map((t) => <i key={t} style={{ backgroundImage: `url(/landing/tree-${t}.webp)` }} />)}
            </div>
            <h3>트리를 꾸며요</h3>
            <p>색과 모양, 배경을 고르고 선물과 눈사람을 놓아요.</p>
          </li>
          <li>
            <div className="ld-pic chat" aria-hidden>
              <span className="me">내 트리에 편지 써 줘!</span>
              <span className="link"><i style={{ backgroundImage: "url(/landing/letters.webp)" }} /><b>민서의 트리</b><small>편지를 달아 주세요</small></span>
              <span className="you">오 바로 쓸게 ㅋㅋ</span>
            </div>
            <h3>링크를 보내요</h3>
            <p>카톡이나 문자로 보내면 끝. 친구는 가입 없이 편지를 쓸 수 있어요.</p>
          </li>
          <li>
            <div className="ld-pic hang" style={{ backgroundImage: "url(/landing/letters.webp)" }} aria-hidden />
            <h3>편지가 장식이 돼요</h3>
            <p>종, 리스, 쿠키. 친구가 고른 장식 하나하나가 편지 한 통이에요.</p>
          </li>
          <li>
            <div className="ld-pic open" aria-hidden>
              <span className="paper"><small>To. 민서</small>올해도 네 덕분에 많이 웃었어. 메리 크리스마스!<small className="from">From. 지우</small></span>
              <span className="lock">🔒 12월 25일에 열려요</span>
            </div>
            <h3>크리스마스에 열어요</h3>
            <p>그날까지는 나도 못 봐요. 25일이 되면 나만 읽을 수 있어요.</p>
          </li>
        </ol>
      </section>

      <section className="ld-sec ld-pick">
        <div className="ld-frame">
          {TREES.map((t) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={t.id} src={`/landing/tree-${t.id}.webp`} alt={pick.id === t.id ? `${t.name} 색 트리` : ""} aria-hidden={pick.id !== t.id} className={pick.id === t.id ? "on" : ""} loading="lazy" width={720} height={810} />
          ))}
        </div>
        <div>
          <h2>어떤 트리가 좋아요?</h2>
          <p>파스텔 색 조합만 12가지예요. 눌러서 구경해 보세요.</p>
          <div className="ld-swatches" role="group" aria-label="트리 색 구경하기">
            {TREES.map((t) => (
              <button key={t.id} className={pick.id === t.id ? "on" : ""} aria-pressed={pick.id === t.id} onClick={() => setPick(t)}>
                <i style={{ background: t.color }} />{t.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="ld-sec ld-malang">
        <h2>말랑이가 옆에서 도와줘요</h2>
        <p>누르면 말랑, 당기면 쭉. 트리를 만들고 링크를 보내면 새 친구가 놀러 와요.</p>
        <ul>
          {MALANG_FRIENDS.map((f) => (
            // eslint-disable-next-line @next/next/no-img-element
            <li key={f.id}><img src={malangArt(f.id, f.id === "mochi" ? "hat" : "plain")} alt="" loading="lazy" width={120} height={120} />{f.name}</li>
          ))}
        </ul>
        <Link className="ld-more" href="/malang">말랑이 만지러 가기 →</Link>
      </section>

      <section className="ld-end">
        <div className="ld-snow" aria-hidden />
        <h2>{left === 0 ? "올해의 트리를 구경해 봐요" : "지금 만들면 크리스마스에 열 수 있어요"}</h2>
        {cta}
        <p className="ld-legal"><Link href="/privacy">개인정보 안내</Link></p>
      </section>
    </main>
  );
}
