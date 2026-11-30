"use client";
// 효과음·캐럴 크기 조절 막대 (🧸 세부 설정과 말랑 놀이터에서 같이 써요)
import { useEffect, useState } from "react";
import { malangBgm } from "@/lib/malangBgm";
import { malangSound } from "@/lib/malangSound";

type Props = { kind: "sfx" | "bgm"; className?: string };

export default function MalangVolume({ kind, className = "" }: Props) {
  const src = kind === "sfx" ? malangSound : malangBgm;
  const [v, setV] = useState(0.5);
  useEffect(() => setV(src.volume), [src]);
  const label = kind === "sfx" ? "효과음 크기" : "캐럴 크기";
  return (
    <input
      type="range" min={0} max={100} step={5} value={Math.round(v * 100)}
      className={`malang-vol ${className}`} aria-label={label} title={`${label} ${Math.round(v * 100)}%`}
      style={{ ["--fill" as string]: `${Math.round(v * 100)}%` }}
      onChange={(e) => { const n = Number(e.target.value) / 100; setV(n); src.setVolume(n); }}
      onPointerUp={() => { if (kind === "sfx") malangSound.ui(); }}
    />
  );
}
