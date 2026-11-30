"use client";
// 말랑 놀이터 — 말랑 친구를 화면 가득 크게 주물러 보는 곳 (로그인 없이 누구나)
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createMalangEngine, type MalangEngine } from "@/lib/malangEngine";
import { malangSound } from "@/lib/malangSound";
import { MALANG_ACCS, MALANG_BOTTOM, MALANG_FRIENDS, isMalangAcc, isMalangFriend, malangArt, malangName, type MalangAcc, type MalangFriend } from "@/lib/malang";

const BGS = {
  sage: { name: "세이지", css: "linear-gradient(#eef2e6, #dbe3cc)" },
  berry: { name: "딸기우유", css: "linear-gradient(#fbe8ee, #f2cdd8)" },
  night: { name: "눈 오는 밤", css: "linear-gradient(#2e3566, #1a1e44)" },
} as const;
type Bg = keyof typeof BGS;
const LINES = ["말랑말랑~", "쫀득쫀득!", "간지러워 >_<", "띠용!", "호호호!", "메리 크리스마스!"];

const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v === null ? d : (JSON.parse(v) as T); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 괜찮아요 */ } },
};

export default function MalangPlayground() {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MalangEngine | null>(null);
  const [friend, setFriend] = useState<MalangFriend>("mochi");
  const [acc, setAcc] = useState<MalangAcc>("hat");
  const [bg, setBg] = useState<Bg>("sage");
  const [count, setCount] = useState(0);
  const [line, setLine] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [me, setMe] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const lineTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readyRef = useRef(false);

  // 주소(?friend=&acc=)나 지난번 고른 걸로 시작
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const f = q.get("friend"), a = q.get("acc");
    setFriend(isMalangFriend(f) ? f : store.get<MalangFriend>("malangPlayFriend", "mochi"));
    setAcc(isMalangAcc(a) ? a : store.get<MalangAcc>("malangPlayAcc", "hat"));
    const b = store.get<string>("malangPlayBg", "sage");
    setBg(b in BGS ? (b as Bg) : "sage");
    const today = new Date().toDateString(), c = store.get("malangPlayCount", { d: "", n: 0 });
    setCount(c.d === today ? c.n : 0);
    setMuted(malangSound.muted);
    fetch("/api/me").then((r) => r.json()).then((d) => setMe(d?.user?.username ?? null)).catch(() => {});
    readyRef.current = true;
  }, []);

  useEffect(() => {
    const say = (t: string) => {
      setLine(t);
      if (lineTimer.current) clearTimeout(lineTimer.current);
      lineTimer.current = setTimeout(() => setLine(null), 1600);
    };
    const engine = createMalangEngine(hostRef.current!, {
      anchor: "center",
      onStretch: () => say(["으아~ 늘어난다!", "쭈욱~", "놓으면 돌아가요~"][Math.floor(Math.random() * 3)]),
      onRelease: (moved) => {
        setCount((n) => {
          const next = n + 1;
          store.set("malangPlayCount", { d: new Date().toDateString(), n: next });
          return next;
        });
        if (!moved && Math.random() < 0.5) say(LINES[Math.floor(Math.random() * LINES.length)]);
      },
    });
    engineRef.current = engine;
    return () => { engine.destroy(); engineRef.current = null; };
  }, []);

  const loaded = useRef(false);
  useEffect(() => {
    if (!readyRef.current) return;
    engineRef.current?.setArt(malangArt(friend, acc), MALANG_BOTTOM[friend], loaded.current).catch(() => {});
    loaded.current = true;
    store.set("malangPlayFriend", friend); store.set("malangPlayAcc", acc);
  }, [friend, acc]);

  const applyToTree = async () => {
    setMsg("내 트리에 저장 중…");
    const r = await fetch("/api/tree", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mascotFriend: friend, mascotAcc: acc, mascot: true }) }).catch(() => null);
    setMsg(r?.ok ? `내 트리의 말랑 친구가 ${malangName(friend)}(으)로 바뀌었어요 ✓` : "저장하지 못했어요. 다시 해 볼까요?");
  };

  const night = bg === "night";
  return (
    <main className="malang-play">
      <header className="mpl-top">
        <Link href={me ? `/tree/${me}` : "/"} className="btn ghost small">← {me ? "내 트리" : "처음으로"}</Link>
        <h1>말랑 놀이터</h1>
        <span className="mpl-count" aria-live="polite">오늘 <b>{count}</b>번 말랑!</span>
      </header>

      <div className="mpl-stage" style={{ background: BGS[bg].css }}>
        {night && <div className="mpl-snow" aria-hidden />}
        <div ref={hostRef} className="mpl-host" aria-label={`${malangName(friend)} (꾹 누르고, 쭉 늘리고, 옆으로 밀어 보세요)`} />
        {line && <div className="mpl-say" role="status">{line}</div>}
        <div className="mpl-tip">꾹 누르고 · 쭉 늘리고 · 옆으로 밀어 보세요</div>
      </div>

      <section className="mpl-controls">
        <div className="mpl-label">친구</div>
        <div className="mpl-friends">
          {MALANG_FRIENDS.map((f) => (
            <button key={f.id} className={`mpl-friend ${friend === f.id ? "on" : ""}`} aria-pressed={friend === f.id} onClick={() => { setFriend(f.id); malangSound.ui(); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={malangArt(f.id, "plain")} alt="" />
              <span>{f.name}</span>
            </button>
          ))}
        </div>
        <div className="mpl-label">꾸미기</div>
        <div className="mpl-chips">
          {MALANG_ACCS.map((a) => (
            <button key={a.id} className={`mpl-chip ${acc === a.id ? "on" : ""}`} aria-pressed={acc === a.id} onClick={() => { setAcc(a.id); malangSound.ui(); }}>{a.name}</button>
          ))}
        </div>
        <div className="mpl-label">배경 · 소리</div>
        <div className="mpl-chips">
          {(Object.keys(BGS) as Bg[]).map((k) => (
            <button key={k} className={`mpl-chip ${bg === k ? "on" : ""}`} aria-pressed={bg === k} onClick={() => { setBg(k); store.set("malangPlayBg", k); }}>{BGS[k].name}</button>
          ))}
          <button className={`mpl-chip ${!muted ? "on" : ""}`} aria-pressed={!muted} onClick={() => { malangSound.setMuted(!muted); setMuted(!muted); if (muted) malangSound.ui(); }}>{muted ? "🔇 소리 꺼짐" : "🔊 소리 켜짐"}</button>
        </div>
        {me && (
          <div className="mpl-apply">
            <button className="btn small" onClick={applyToTree}>🎄 이 친구를 내 트리에도 데려가기</button>
            {msg && <span className="mpl-msg" role="status">{msg}</span>}
          </div>
        )}
      </section>
    </main>
  );
}
