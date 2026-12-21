"use client";
// 🏆 미션 도감 — 끝낸 미션엔 도장, 남은 미션엔 받을 선물과 바로 하러 가는 버튼
// 여는 곳: 내 트리 화면 왼쪽 위, 말랑 놀이터 오른쪽 위. 미션 내용은 lib/malang.ts 에서 고쳐요
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EMPTY_METRICS, MAIN_MISSIONS, MALANG_MISSIONS, missionDone, nextMission, rewardName, type MalangMission } from "@/lib/malang";
import GiftIcon from "@/components/GiftIcon";
import { track } from "@/lib/track";
import { useMalangMine, useMalangTree } from "@/lib/malangBus";

/** 진행도가 적힌 버튼. 누르면 도감이 열려요 */
export default function MissionButton({ className = "" }: { className?: string }) {
  const mine = useMalangMine();
  const [open, setOpen] = useState(false);
  const x = mine?.metrics ?? EMPTY_METRICS;
  const done = MAIN_MISSIONS.filter((m) => missionDone(m, x)).length;
  return (
    <>
      <button type="button" className={`mission-btn ${className}`} onClick={() => { track.act("mission"); setOpen(true); }} aria-haspopup="dialog">
        🏆 미션 <b>{done}/{MAIN_MISSIONS.length}</b>
      </button>
      {/* 버튼이 있는 줄보다 위에 뜨도록 body 에 바로 그려요 */}
      {open && createPortal(<MissionBook onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function MissionBook({ onClose }: { onClose: () => void }) {
  const mine = useMalangMine(), tree = useMalangTree();
  const x = mine?.metrics ?? EMPTY_METRICS;
  const next = nextMission(x);
  const done = MAIN_MISSIONS.filter((m) => missionDone(m, x)).length;
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); before?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 하러 가기. 가입 → 트리 → 나머지 순서라, 앞 단계가 안 끝났으면 버튼 대신 순서를 알려 줘요 */
  const action = (m: MalangMission) => {
    if (m.id === "reply1") { // 기다리는 친구가 있을 때만 할 수 있어요
      const r = mine?.replies[0];
      return r ? <Link className="btn small" href={`/tree/${r.username}?write=1`} onClick={() => { track.act("reply"); onClose(); }}>💌 {r.nickname}님에게 답장</Link>
        : mine?.maybe.length ? (tree?.isOwner && tree.onInbox ? <button type="button" className="btn small" onClick={() => { onClose(); tree.onInbox?.(); }}>📬 편지함 보기</button> : <Link className="btn small" href={`/tree/${mine.user}?inbox=1`}>📬 편지함 보기</Link>)
        : <span className="mb-wait">답장을 기다리는 친구가 생기면 할 수 있어요</span>;
    }
    const cls = `btn small ${m === next ? "" : "ghost"}`;
    const wait = !mine && m.id !== "signup" ? "가입하면 할 수 있어요" : !x.tree && (m.id === "share" || m.id === "receive1") ? "트리를 만들면 할 수 있어요" : "";
    if (wait) return <span className="mb-wait">{wait}</span>;
    if (m.id === "share" || m.id === "receive1") {
      if (tree?.isOwner && tree.onShare) return <button type="button" className={cls} onClick={() => { onClose(); tree.onShare?.(); }}>{m.todo}</button>;
      return <Link className={cls} href={`/tree/${mine!.user}?share=1`}>{m.todo}</Link>;
    }
    return <Link className={cls} href={m.id === "signup" ? "/signup" : m.id === "tree" ? "/edit" : "/friends"}>{m.todo}</Link>;
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal mission-book" role="dialog" aria-modal="true" aria-label="미션 도감" onClick={(e) => e.stopPropagation()}>
        <button ref={closeRef} className="close" onClick={onClose} aria-label="닫기">×</button>
        <h2>🏆 미션 도감</h2>
        <p className="mb-sum">{next ? <>{MAIN_MISSIONS.length}개 중 <b>{done}개</b> 완료! 미션을 하면 말랑 친구와 꾸미기가 열려요</> : <><b>모두 완료!</b> 말랑 친구들을 다 만났어요 🎉</>}</p>
        <div className="mb-bar" aria-hidden><i style={{ width: `${(done / MAIN_MISSIONS.length) * 100}%` }} /></div>
        <ul>
          {MALANG_MISSIONS.map((m) => {
            const ok = missionDone(m, x);
            return (
              <li key={m.id} className={ok ? "done" : m === next ? "next" : ""}>
                <div className="mb-head">
                  <b>{m.bonus && <span className="mb-bonus">보너스</span>}{m.title}</b>
                  {ok && <span className="mb-stamp">완료</span>}
                </div>
                {m.rewards.length ? (
                  <div className="mb-gifts" aria-label={ok ? "받은 선물" : "받을 선물"}>
                    {m.rewards.map((g) => (
                      <span key={g.kind + g.id}>
                        <GiftIcon gift={g} />
                        {g.kind === "friend" ? rewardName(g) : rewardName(g).replace(/^\S+\s/, "")}
                      </span>
                    ))}
                  </div>
                ) : <p className="mb-none">선물은 친구가 써 준 편지예요 💌</p>}
                {!ok && action(m)}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
