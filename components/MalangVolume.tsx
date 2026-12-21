"use client";
// 말랑이 소리·캐럴 크기 조절 막대와 버튼 소리 스위치 (🧸 세부 설정과 말랑 놀이터에서 같이 써요)
import { useEffect, useState } from "react";
import { malangBgm } from "@/lib/malangBgm";
import { malangSound } from "@/lib/malangSound";

type Props = { kind: "sfx" | "bgm"; className?: string; /** 꺼져 있을 때 막대를 움직이면 켜져요 */ onWake?: () => void };

export default function MalangVolume({ kind, className = "", onWake }: Props) {
  const src = kind === "sfx" ? malangSound : malangBgm;
  const [v, setV] = useState(0.5);
  useEffect(() => setV(src.volume), [src]);
  const label = kind === "sfx" ? "말랑이 소리 크기" : "캐럴 크기";
  return (
    <input
      type="range" min={0} max={100} step={5} value={Math.round(v * 100)}
      className={`malang-vol ${className}`} aria-label={label} title={`${label} ${Math.round(v * 100)}%`}
      style={{ ["--fill" as string]: `${Math.round(v * 100)}%` }}
      onChange={(e) => { const n = Number(e.target.value) / 100; setV(n); src.setVolume(n); if (kind === "sfx" && n > 0 && malangSound.muted) { malangSound.setMuted(false); onWake?.(); } }}
      onPointerUp={() => { if (kind === "sfx") malangSound.press(); }}
    />
  );
}

/** 버튼을 누를 때 나는 도각 소리 켜고 끄기 */
export function UiSoundToggle({ className, onClass = "on" }: { className: string; onClass?: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(malangSound.uiOn), []);
  return (
    <button className={`${className} ${on ? onClass : ""}`} aria-pressed={on} aria-label={on ? "버튼 소리 끄기" : "버튼 소리 켜기"} title={on ? "버튼 소리 켜짐" : "버튼 소리 꺼짐"}
      onClick={() => { malangSound.setUi(!on); setOn(!on); malangSound.ui(); }}>{on ? "🔊" : "🔇"}</button>
  );
}
