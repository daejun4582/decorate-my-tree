"use client";
// ☰ 휴대폰 트리 화면의 메뉴 — 자주 안 쓰는 버튼을 모아 둬요 (PC 에선 안 보여요: globals.css .only-phone)
import { useEffect, useRef, useState } from "react";

export default function TreeMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div className={`tree-menu only-phone ${open ? "open" : ""}`}>
      <button ref={btn} type="button" className="btn small ghost tm-btn" aria-expanded={open} aria-label="메뉴" onClick={() => setOpen((o) => !o)}>☰</button>
      {open && <button type="button" className="tm-back" tabIndex={-1} aria-label="메뉴 닫기" onClick={() => setOpen(false)} />}
      {/* 닫아도 지우지 않고 숨기기만 해요 (메뉴에서 연 미션 도감이 같이 닫히지 않게) */}
      <div className="tm-list" hidden={!open} onClick={() => setOpen(false)}>{children}</div>
    </div>
  );
}
