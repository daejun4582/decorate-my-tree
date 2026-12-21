"use client";
// 말랑 놀이터 — 말랑 친구를 화면 가득 크게 주물러 보는 곳 (로그인 없이 누구나)
import { track } from "@/lib/track";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createMalangEngine, type MalangEngine } from "@/lib/malangEngine";
import { malangSound } from "@/lib/malangSound";
import { malangBgm } from "@/lib/malangBgm";
import MissionButton from "@/components/MissionBook";
import MalangVolume, { UiSoundToggle } from "@/components/MalangVolume";
import { addSquish } from "@/lib/malangSquish";
import { malangHearts } from "@/lib/malangHearts";
import { BASE_ACCS, DEFAULT_ACC, MALANG_ACCS, MALANG_BOTTOM, MALANG_FRIENDS, isMalangAcc, missionFor, isMalangFriend, malangArt, malangName, type MalangAcc, type MalangFriend } from "@/lib/malang";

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
  const [bg, setBg] = useState<Bg>("night");
  const [count, setCount] = useState(0);
  const [line, setLine] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [bgm, setBgm] = useState({ on: false, title: "" });
  useEffect(() => malangBgm.subscribe((on, title) => setBgm({ on, title })), []);
  const [me, setMe] = useState<string | null>(null);
  const [okFriends, setOkFriends] = useState<MalangFriend[]>(["mochi"]);
  const [okAccs, setOkAccs] = useState<MalangAcc[]>(BASE_ACCS);
  const meRef = useRef<string | null>(null); meRef.current = me;
  const [msg, setMsg] = useState("");
  const lineTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readyRef = useRef(false);

  // 주소(?friend=&acc=)나 지난번 고른 걸로 시작
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const f = q.get("friend"), a = q.get("acc");
    setFriend(isMalangFriend(f) ? f : store.get<MalangFriend>("malangPlayFriend", "mochi"));
    setAcc(isMalangAcc(a) ? a : store.get<MalangAcc>("malangPlayAcc", DEFAULT_ACC));
    const b = store.get<string>("malangPlayBg", "night");
    setBg(b in BGS ? (b as Bg) : "night");
    const today = new Date().toDateString(), c = store.get("malangPlayCount", { d: "", n: 0 });
    setCount(c.d === today ? c.n : 0);
    setMuted(malangSound.muted);
    // 내 말랑: 열린 친구·꾸미기만 고를 수 있어요 (로그인 전엔 말랑산타만)
    fetch("/api/malang").then((r) => r.json()).then((d) => {
      if (!d?.user) return;
      setMe(d.user); setOkFriends(d.unlockedFriends); setOkAccs(d.unlockedAccs);
      if (!isMalangFriend(f)) setFriend(d.friend);
      if (!isMalangAcc(a)) setAcc(d.acc);
    }).catch(() => {});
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
        addSquish(!!meRef.current); malangHearts.pop();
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
  const showF: MalangFriend = okFriends.includes(friend) ? friend : "mochi", showA: MalangAcc = okAccs.includes(acc) ? acc : DEFAULT_ACC;
  useEffect(() => {
    if (!readyRef.current) return;
    engineRef.current?.setArt(malangArt(showF, showA), MALANG_BOTTOM[showF], loaded.current).catch(() => {});
    loaded.current = true;
    store.set("malangPlayFriend", friend); store.set("malangPlayAcc", acc);
  }, [showF, showA, friend, acc]);

  const applyToMe = async () => {
    setMsg("저장 중…");
    const r = await fetch("/api/malang", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ friend: showF, acc: showA }) }).catch(() => null);
    setMsg(r?.ok ? `이제 ${malangName(showF)}가 어디서나 따라다녀요 ✓` : "저장하지 못했어요. 다시 해 볼까요?");
    window.dispatchEvent(new Event("malang:refresh"));
  };
  // 주소로 잠긴 친구를 열려고 하면 열린 것으로
  const fOk = okFriends.includes(friend), aOk = okAccs.includes(acc);
  const lockTitle = (kind: "friend" | "acc", id: string) => `🔒 ${missionFor(kind, id)?.title ?? ""}`;

  // 잠긴 걸 누르면 말랑이가 여는 방법을 알려 줘요
  const explainLock = (kind: "friend" | "acc", id: string) => {
    setLine(me ? missionFor(kind, id)?.hint ?? null : "가입하면 다른 친구들도 만날 수 있어요!");
    if (lineTimer.current) clearTimeout(lineTimer.current);
    lineTimer.current = setTimeout(() => setLine(null), 4000);
  };

  const night = bg === "night";
  return (
    <main className="malang-play">
      <header className="mpl-top">
        <Link href={me ? `/tree/${me}` : "/"} className="btn ghost small">← {me ? "내 트리" : "처음으로"}</Link>
        <h1>말랑 놀이터</h1>
        <span className="mpl-count" aria-live="polite">오늘 <b>{count}</b>번 말랑!</span>
      </header>

      <div className="mpl-body">
        <div className="mpl-stage" style={{ background: BGS[bg].css }}>
          {night && <div className="mpl-snow" aria-hidden />}
          <div ref={hostRef} className="mpl-host" aria-label={`${malangName(showF)} (꾹 누르고, 쭉 늘리고, 옆으로 밀어 보세요)`} />
          {line && <div className="mpl-say" role="status">{line}</div>}
          <div className="mpl-tip">꾹 누르고 · 쭉 늘리고 · 옆으로 밀어 보세요</div>
        </div>

        <aside className="mpl-panel" aria-label="말랑이 고르기">
          <MissionButton className="wide" />
          <section className="mpl-sec">
            <h2>친구</h2>
            <div className="mpl-friends">
              {MALANG_FRIENDS.map((f) => (
                <button key={f.id} className={`mpl-friend ${showF === f.id ? "on" : ""} ${okFriends.includes(f.id) ? "" : "locked"}`} aria-pressed={showF === f.id}
                  title={okFriends.includes(f.id) ? f.name : lockTitle("friend", f.id)} onClick={() => { malangSound.ui(); if (okFriends.includes(f.id)) setFriend(f.id); else explainLock("friend", f.id); }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={malangArt(f.id, "plain")} alt="" />
                  <span>{okFriends.includes(f.id) ? f.name : `🔒 ${f.name}`}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="mpl-sec">
            <h2>꾸미기</h2>
            <div className="mpl-accs">
              {MALANG_ACCS.map((a) => (
                <button key={a.id} className={`mpl-acc ${showA === a.id ? "on" : ""} ${okAccs.includes(a.id) ? "" : "locked"}`} aria-pressed={showA === a.id}
                  title={okAccs.includes(a.id) ? a.name : lockTitle("acc", a.id)} onClick={() => { malangSound.ui(); if (okAccs.includes(a.id)) setAcc(a.id); else explainLock("acc", a.id); }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={malangArt(showF, a.id)} alt="" />
                  <span>{okAccs.includes(a.id) ? a.name.replace(/^\S+\s/, "") : `🔒 ${a.name.replace(/^\S+\s/, "")}`}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="mpl-sec">
            <h2>배경</h2>
            <div className="mpl-bgs">
              {(Object.keys(BGS) as Bg[]).map((k) => (
                <button key={k} className={`mpl-bg ${bg === k ? "on" : ""}`} aria-pressed={bg === k} onClick={() => { setBg(k); store.set("malangPlayBg", k); malangSound.ui(); }}>
                  <i style={{ background: BGS[k].css }} aria-hidden />{BGS[k].name}
                </button>
              ))}
            </div>
          </section>

          <section className="mpl-sec">
            <h2>소리</h2>
            <div className="mpl-sound">
              <span>버튼</span>
              <UiSoundToggle className="mpl-icon" />
              <span className="mpl-sound-note">누를 때 도각 소리</span>
              <span>말랑이</span>
              <button className={`mpl-icon ${!muted ? "on" : ""}`} aria-pressed={!muted} aria-label={muted ? "말랑이 소리 켜기" : "말랑이 소리 끄기"}
                onClick={() => { malangSound.setMuted(!muted); setMuted(!muted); malangSound.ui(); }}>{muted ? "🔇" : "🔊"}</button>
              <MalangVolume kind="sfx" className="dark" onWake={() => setMuted(false)} />
              <span />
              <span>캐럴</span>
              <button className={`mpl-icon ${bgm.on ? "on" : ""}`} aria-pressed={bgm.on} aria-label={bgm.on ? "캐럴 끄기" : "캐럴 틀기"} title={bgm.on ? bgm.title : "캐럴 꺼짐"}
                onClick={() => { track.act("music"); malangBgm.set(!bgm.on); }}>{bgm.on ? "🎵" : "🔈"}</button>
              <MalangVolume kind="bgm" className="dark" />
              <button className="mpl-icon" onClick={() => malangBgm.next()} disabled={!bgm.on} aria-label="다음 곡" title={`다음 곡 (지금: ${bgm.title})`}>⏭</button>
            </div>
            {bgm.on && <div className="mpl-now">♪ {bgm.title}</div>}
          </section>

          {me ? (
            <div className="mpl-apply">
              <button className="btn" onClick={applyToMe} disabled={!fOk || !aOk}>🧸 이 모습으로 데리고 다니기</button>
              {msg && <span className="mpl-msg" role="status">{msg}</span>}
            </div>
          ) : (
            <div className="mpl-apply">
              <Link className="btn" href="/signup">🎄 가입하고 친구들 열기</Link>
              <span className="mpl-msg">링크만 공유해도 친구 3명이 한꺼번에 놀러 와요</span>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
