"use client";
// 말랑 친구 집사 — 화면 오른쪽 아래에서 인사하고, 안내하고, 만지면 말랑하게 반응해요
// 발밑의 🧸 버튼 = 말랑이 설정창 (친구·꾸미기는 트리 주인만, 소리·크기·숨기기는 누구나 내 기기에만)
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createMalangEngine, type MalangEngine } from "@/lib/malangEngine";
import { malangSound } from "@/lib/malangSound";
import { MALANG_ACCS, MALANG_BOTTOM, MALANG_FRIENDS, malangArt, malangName, type MalangAcc, type MalangFriend } from "@/lib/malang";

type Props = {
  ownerNickname: string;
  isOwner: boolean;
  letterCount: number;
  canRead: boolean;
  dday: number;
  friend: MalangFriend;
  acc: MalangAcc;
  onWrite?: () => void; // 방문자: 편지 쓰기
  onShare?: () => void; // 주인: 링크 보내기
};

type Bubble = { text: string; action?: { label: string; run: () => void } } | null;
type Size = "small" | "normal" | "big";
const SIZE_SCALE: Record<Size, number> = { small: 0.75, normal: 1, big: 1.35 };

// 말랑이 대사 (학생들이 고쳐 보기 좋은 곳)
const TAP_LINES = ["메리 크리스마스!", "말랑말랑~", "호호호!", "편지 써 줘서 고마워!", "선물 받고 싶다~", "눈이 펑펑!", "간지러워 >_<"];
const STRETCH_LINES = ["으아~ 늘어난다!", "말랑말랑~", "띠용!", "놓으면 돌아가요~"];
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

const local = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v === null ? d : (JSON.parse(v) as T); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 안 돼도 괜찮아요 */ } },
};

export default function SantaCompanion(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MalangEngine | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const [friend, setFriend] = useState<MalangFriend>(props.friend);
  const [acc, setAcc] = useState<MalangAcc>(props.acc);
  const [bubble, setBubble] = useState<Bubble>(null);
  const [line, setLine] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [size, setSize] = useState<Size>("normal");
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [head, setHead] = useState(160);
  const [saveMsg, setSaveMsg] = useState("");
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lineTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevCount = useRef<number | null>(null);

  const basePx = narrow ? 104 : 150;
  const px = Math.round(basePx * SIZE_SCALE[size]);

  const show = (b: Bubble, sec = 6) => {
    setBubble(b);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (b) hideTimer.current = setTimeout(() => setBubble(null), sec * 1000);
  };
  const say = (text: string, sec = 1.8) => {
    setLine(text);
    if (lineTimer.current) clearTimeout(lineTimer.current);
    lineTimer.current = setTimeout(() => setLine(null), sec * 1000);
  };

  const tips = () => {
    const p = propsRef.current;
    const list = p.isOwner
      ? [
          "트리를 드래그하면 빙글 돌려볼 수 있어요",
          p.canRead ? "편지 장식을 눌러서 읽어봐요!" : `편지는 크리스마스에 열 수 있어요 (D-${p.dday})`,
          "발밑 🧸 를 누르면 저를 바꾸거나 모자를 씌울 수 있어요",
        ]
      : [
          "장식에 마우스를 올리면 누가 썼는지 보여요",
          "편지는 트리 주인만 크리스마스에 읽을 수 있어요",
          "⭐ 를 누르면 친구 목록에 저장돼요",
          "🧸 를 누르면 말랑 놀이터에서 크게 만질 수 있어요",
        ];
    return pick(list);
  };

  const greet = () => {
    const p = propsRef.current;
    if (p.isOwner) {
      if (!local.get("malangHint", false)) { local.set("malangHint", true); show({ text: "저를 바꾸고 싶으면 발밑 🧸 를 눌러요!" }, 7); return; }
      if (p.letterCount > 0)
        show({ text: p.canRead ? `편지 ${p.letterCount}통이 와 있어요! 눌러서 읽어봐요 💌` : `편지 ${p.letterCount}통이 도착했어요! 크리스마스(D-${p.dday})에 열어봐요` }, 7);
      else show({ text: "아직 편지가 없어요. 친구들에게 링크를 보내볼까요?", action: p.onShare && { label: "🔗 링크 보내기", run: p.onShare } }, 8);
    } else {
      show({ text: `${p.ownerNickname}의 트리에 온 걸 환영해요! 🎄`, action: p.onWrite && { label: "💌 편지 쓰기", run: p.onWrite } }, 8);
    }
  };

  // 내 기기에 저장된 설정 (소리·크기·숨기기)
  useEffect(() => {
    setMuted(malangSound.muted);
    setSize(local.get<Size>("malangSize", "normal"));
    setHidden(local.get("malangHidden", false));
    const mq = matchMedia("(max-width: 600px)");
    const onMq = () => setNarrow(mq.matches);
    onMq(); mq.addEventListener("change", onMq);
    return () => mq.removeEventListener("change", onMq);
  }, []);

  // 말랑 엔진 (한 번만 만들고, 친구·꾸미기·크기가 바뀌면 그것만 바꿔요)
  useEffect(() => {
    if (hidden) return;
    const engine = createMalangEngine(hostRef.current!, {
      anchor: "corner",
      size: px,
      onStretch: () => say(pick(STRETCH_LINES)),
      onRelease: (moved) => {
        if (moved) return;
        const r = Math.random();
        if (r < 0.55) say(pick(TAP_LINES));
        else if (r < 0.8) show({ text: tips() }, 4.5);
      },
    });
    engineRef.current = engine;
    engine.setArt(malangArt(friend, acc), MALANG_BOTTOM[friend]).then(() => setHead(engine.headHeight())).catch(() => {});
    const hello = setTimeout(greet, 900);
    return () => { clearTimeout(hello); engine.destroy(); engineRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden]);

  const firstArt = useRef(true);
  useEffect(() => {
    if (firstArt.current) { firstArt.current = false; return; }
    const e = engineRef.current; if (!e) return;
    e.setArt(malangArt(friend, acc), MALANG_BOTTOM[friend], true).then(() => setHead(e.headHeight())).catch(() => {});
  }, [friend, acc]);

  useEffect(() => {
    const e = engineRef.current; if (!e) return;
    e.setSize(px);
    requestAnimationFrame(() => setHead(e.headHeight()));
  }, [px]);

  // 새 편지가 오면 출렁!
  useEffect(() => {
    if (prevCount.current !== null && props.letterCount > prevCount.current) {
      engineRef.current?.bounce(0.16);
      show({ text: "편지 왔어요! 💌" }, 4);
    }
    prevCount.current = props.letterCount;
  }, [props.letterCount]);

  // 트리 주인: 친구·꾸미기를 바로 트리에 저장
  const saveMascot = async (patch: { mascotFriend?: MalangFriend; mascotAcc?: MalangAcc }) => {
    if (patch.mascotFriend) setFriend(patch.mascotFriend);
    if (patch.mascotAcc) setAcc(patch.mascotAcc);
    malangSound.ui();
    setSaveMsg("저장 중…");
    const r = await fetch("/api/tree", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }).catch(() => null);
    setSaveMsg(r?.ok ? "저장했어요 ✓" : "저장하지 못했어요. 다시 해 볼까요?");
    setTimeout(() => setSaveMsg(""), 2000);
  };
  const changeSize = (s: Size) => { setSize(s); local.set("malangSize", s); malangSound.ui(); };
  const hide = () => { setHidden(true); setOpen(false); local.set("malangHidden", true); };
  const unhide = () => { setHidden(false); local.set("malangHidden", false); };

  const text = line ?? bubble?.text ?? null;
  const name = malangName(friend);

  const panel = open && (
    <div className="malang-panel" role="dialog" aria-label={`${name} 설정`}>
      <div className="mp-head"><b>🧸 {name}</b><button className="mp-x" onClick={() => setOpen(false)} aria-label="닫기">✕</button></div>
      {props.isOwner ? (
        <>
          <div className="mp-label">친구 고르기</div>
          <div className="mp-friends">
            {MALANG_FRIENDS.map((f) => (
              <button key={f.id} className={`mp-friend ${friend === f.id ? "on" : ""}`} aria-pressed={friend === f.id} onClick={() => saveMascot({ mascotFriend: f.id })} title={f.name}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={malangArt(f.id, acc)} alt={f.name} />
              </button>
            ))}
          </div>
          <div className="mp-label">꾸미기</div>
          <div className="mp-chips">
            {MALANG_ACCS.map((a) => (
              <button key={a.id} className={`mp-chip ${acc === a.id ? "on" : ""}`} aria-pressed={acc === a.id} onClick={() => saveMascot({ mascotAcc: a.id })}>{a.name}</button>
            ))}
          </div>
          <div className="mp-note" role="status">{saveMsg || "고른 친구는 방문자에게도 똑같이 보여요"}</div>
        </>
      ) : (
        <div className="mp-note">친구와 꾸미기는 트리 주인만 바꿀 수 있어요</div>
      )}
      <div className="mp-label">내 화면에서만</div>
      <div className="mp-chips">
        <button className={`mp-chip ${!muted ? "on" : ""}`} aria-pressed={!muted} onClick={() => { malangSound.setMuted(!muted); setMuted(!muted); if (muted) malangSound.ui(); }}>{muted ? "🔇 소리 꺼짐" : "🔊 소리 켜짐"}</button>
        {(["small", "normal", "big"] as Size[]).map((s) => (
          <button key={s} className={`mp-chip ${size === s ? "on" : ""}`} aria-pressed={size === s} onClick={() => changeSize(s)}>{s === "small" ? "작게" : s === "normal" ? "보통" : "크게"}</button>
        ))}
        <button className="mp-chip" onClick={hide}>🙈 숨기기</button>
      </div>
      <Link className="btn mp-play" href={`/malang?friend=${friend}&acc=${acc}`}>🎮 말랑 놀이터에서 크게 만지기</Link>
    </div>
  );

  if (hidden)
    return (
      <div className="malang-dock hidden">
        <button className="malang-gear" onClick={unhide} aria-label="말랑이 다시 보이기" title="말랑이 다시 보이기">🧸</button>
      </div>
    );

  return (
    <div className="malang-dock" style={{ width: Math.round(px * 2.3), height: Math.round(px * 2.1) }}>
      <div ref={hostRef} className="malang-stage" aria-label={`${name} (꾹 누르거나 잡아당겨 보세요)`} />
      {text && (
        <div className={`santa-say ${line ? "line" : ""}`} role="status" style={{ bottom: head + 10 }}>
          <span>{text}</span>
          {!line && bubble?.action && (
            <button className="btn small" onClick={() => { bubble.action!.run(); setBubble(null); }}>{bubble.action.label}</button>
          )}
        </div>
      )}
      <button className="malang-gear" onClick={() => { setOpen((o) => !o); malangSound.ui(); }} aria-expanded={open} aria-label={`${name} 설정`} title="말랑이 설정">🧸</button>
      {panel}
    </div>
  );
}
