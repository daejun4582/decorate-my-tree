"use client";
// 말랑 친구 집사 — 화면 오른쪽 아래에 늘 있으면서 인사하고, 안내하고, 만지면 말랑하게 반응해요
// (그림 한 장을 격자로 휘게 하는 lib/malangEngine.ts, 소리는 lib/malangSound.ts)
import { useEffect, useRef, useState } from "react";
import { createMalangEngine, type MalangEngine } from "@/lib/malangEngine";
import { malangSound } from "@/lib/malangSound";
import { MALANG_BOTTOM, malangArt, malangName, type MalangAcc, type MalangFriend } from "@/lib/malang";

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

export default function SantaCompanion(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MalangEngine | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [bubble, setBubble] = useState<Bubble>(null);
  const [muted, setMuted] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevCount = useRef<number | null>(null);

  const show = (b: Bubble, sec = 6) => {
    setBubble(b);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (b) hideTimer.current = setTimeout(() => setBubble(null), sec * 1000);
  };

  // 집사의 말 (상황에 맞게)
  const tips = () => {
    const p = propsRef.current;
    const list = p.isOwner
      ? [
          "트리를 드래그하면 빙글 돌려볼 수 있어요",
          p.canRead ? "편지 장식을 눌러서 읽어봐요!" : `편지는 크리스마스에 열 수 있어요 (D-${p.dday})`,
          "🎨 꾸미기에서 저를 바꾸거나 모자를 씌울 수 있어요",
          "저를 꾹 누르거나 쭉 늘려 보세요! 말랑해요~",
        ]
      : [
          "장식에 마우스를 올리면 누가 썼는지 보여요",
          "편지는 트리 주인만 크리스마스에 읽을 수 있어요",
          "⭐ 를 누르면 친구 목록에 저장돼요",
          "저를 꾹 누르거나 쭉 늘려 보세요! 말랑해요~",
          "메리 크리스마스! 🎄",
        ];
    return list[Math.floor(Math.random() * list.length)];
  };

  const greet = () => {
    const p = propsRef.current;
    if (p.isOwner) {
      if (p.letterCount > 0)
        show({ text: p.canRead ? `편지 ${p.letterCount}통이 와 있어요! 눌러서 읽어봐요 💌` : `편지 ${p.letterCount}통이 도착했어요! 크리스마스(D-${p.dday})에 열어봐요` }, 7);
      else show({ text: "아직 편지가 없어요. 친구들에게 링크를 보내볼까요?", action: p.onShare && { label: "🔗 링크 보내기", run: p.onShare } }, 8);
    } else {
      show({ text: `${p.ownerNickname}의 트리에 온 걸 환영해요! 🎄`, action: p.onWrite && { label: "💌 편지 쓰기", run: p.onWrite } }, 8);
    }
  };

  useEffect(() => setMuted(malangSound.muted), []);

  // 말랑 엔진 (한 번만 만들고, 친구·꾸미기가 바뀌면 그림만 바꿔요)
  useEffect(() => {
    const engine = createMalangEngine(hostRef.current!, {
      onRelease: (moved) => { if (!moved && Math.random() < 0.6) show({ text: tips() }, 4.5); },
    });
    engineRef.current = engine;
    const hello = setTimeout(greet, 900);
    return () => { clearTimeout(hello); engine.destroy(); engineRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstArt = useRef(true);
  useEffect(() => {
    const keep = !firstArt.current;
    firstArt.current = false;
    engineRef.current?.setArt(malangArt(props.friend, props.acc), MALANG_BOTTOM[props.friend], keep).catch(() => { /* 그림을 못 불러오면 그대로 */ });
  }, [props.friend, props.acc]);

  // 새 편지가 오면 출렁!
  useEffect(() => {
    if (prevCount.current !== null && props.letterCount > prevCount.current) {
      engineRef.current?.bounce(0.16);
      show({ text: "편지 왔어요! 💌" }, 4);
    }
    prevCount.current = props.letterCount;
  }, [props.letterCount]);

  return (
    <div className="santa-companion">
      {bubble && (
        <div className="santa-say" role="status">
          <span>{bubble.text}</span>
          {bubble.action && (
            <button className="btn small" onClick={() => { bubble.action!.run(); setBubble(null); }}>{bubble.action.label}</button>
          )}
        </div>
      )}
      <div ref={hostRef} className="santa-canvas" aria-label={`${malangName(props.friend)} (꾹 누르거나 잡아당겨 보세요)`} />
      <button
        className="santa-sound"
        onClick={() => { malangSound.setMuted(!muted); setMuted(!muted); if (muted) malangSound.ui(); }}
        aria-label={muted ? "말랑 소리 켜기" : "말랑 소리 끄기"}
        title={muted ? "소리 켜기" : "소리 끄기"}
      >
        {muted ? "🔇" : "🔊"}
      </button>
    </div>
  );
}
