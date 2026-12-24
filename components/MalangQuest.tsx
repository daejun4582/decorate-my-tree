"use client";
// 첫 여행: 가입 → 트리 꾸미기 → 링크 보내기 를 미션처럼 이어 주는 화면
// - QuestSteps  = 1·2·3 진행 줄 (가입 화면, 꾸미기 화면, 내 트리 화면에 늘 보여요)
// - QuestScene  = 미션을 하나 끝낼 때마다 말랑이가 뛰어나와 축하하고 다음 할 일을 알려 주는 큰 화면
// 언제 어떤 장면이 나올지는 components/MalangDock.tsx 의 openScene() 이 정해요
import { useEffect, useRef } from "react";
import GiftIcon from "@/components/GiftIcon";
import { malangArt, rewardName, type MalangAcc, type MalangFriend, type MalangReward } from "@/lib/malang";

export const QUEST_STEPS = [
  { icon: "🎄", name: "가입하기" },
  { icon: "🎨", name: "트리 꾸미기" },
  { icon: "🔗", name: "링크 보내기" },
];

/** done = 끝낸 미션 수, stamp = 방금 끝낸 칸에 도장 '쾅' */
export function QuestSteps({ done, stamp = false }: { done: number; stamp?: boolean }) {
  return (
    <ol className="quest-steps" aria-label={`미션 ${QUEST_STEPS.length}개 중 ${done}개 완료`}>
      {QUEST_STEPS.map((s, i) => (
        <li key={s.name} className={`${i < done ? "done" : i === done ? "now" : ""} ${stamp && i === done - 1 ? "stamp" : ""}`} aria-current={i === done ? "step" : undefined}>
          <i aria-hidden>{i < done ? "✓" : s.icon}</i>{s.name}
        </li>
      ))}
    </ol>
  );
}

export type Scene = {
  /** 첫 여행 단계 (가입 → 트리 → 링크). 여행과 상관없는 장면이면 비워 둬요 */
  done?: number;
  title: string;
  text: string;
  /** 방금 받은 선물 */
  gifts?: MalangReward[];
  main: { label: string; run: () => void };
  /** 두 번째 버튼 (예: 같이 쓸 친구 부르기) */
  extra?: { label: string; run: () => void };
  later: { label: string; run: () => void };
};

const CONFETTI = ["#ffd34d", "#e2607a", "#7fd88a", "#9fd0ff", "#ffffff"];

export function QuestScene({ scene, friend, acc }: { scene: Scene; friend: MalangFriend; acc: MalangAcc }) {
  const mainRef = useRef<HTMLButtonElement>(null);
  const laterRef = useRef(scene.later.run); laterRef.current = scene.later.run;
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && laterRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scene]);
  return (
    <div className="modal-bg quest-bg" role="dialog" aria-modal="true" aria-labelledby="quest-title">
      <div className="quest-confetti" aria-hidden>
        {Array.from({ length: 22 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, background: CONFETTI[i % CONFETTI.length], animationDelay: `${(i % 7) * 0.13}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />
        ))}
      </div>
      <div className="quest-card" key={scene.title}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="quest-malang" src={malangArt(friend, acc)} alt="" />
        <h2 id="quest-title">{scene.title}</h2>
        {scene.done !== undefined && <QuestSteps done={scene.done} stamp />}
        {!!scene.gifts?.length && (
          <div className="quest-gifts">
            {scene.gifts.map((g, i) => (
              <span key={g.kind + g.id} style={{ animationDelay: `${0.5 + i * 0.14}s` }}>
                <GiftIcon gift={g} />
                {rewardName(g).replace(/^[^가-힣]+/, "")}
              </span>
            ))}
          </div>
        )}
        <p>{scene.text}</p>
        <button ref={mainRef} className="btn block" onClick={scene.main.run}>{scene.main.label}</button>
        {scene.extra && <button className="btn block green quest-extra" onClick={scene.extra.run}>{scene.extra.label}</button>}
        <button className="quest-later" onClick={scene.later.run}>{scene.later.label}</button>
      </div>
    </div>
  );
}
