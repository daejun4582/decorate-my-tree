"use client";
// 무엇에 관심 있는지, 얼마나 머무는지 세기 → /admin 현황판
// 누구인지는 보내지 않아요. "몇 번, 몇 초" 숫자만 모아서 가끔 한꺼번에 보내요
import { malangBus } from "./malangBus";
import { STAYS, type Act, type Screen } from "./visitKeys";

const IDLE = 60_000; // 1분 동안 아무것도 안 하면 자리를 비운 걸로 보고 시간을 멈춰요
let add: Record<string, number> = {};
let path = "", viewed = "", lastTouch = 0, started = false;

const bump = (k: string, n = 1) => { add[k] = (add[k] ?? 0) + n; };
const ss = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* 저장이 막힌 브라우저 */ } },
};
/** 이번 방문(탭)에서 처음일 때만 세요 */
const once = (k: string) => { if (ss.get(`t:${k}`)) return; ss.set(`t:${k}`, "1"); if (ss.get(`t:${k}`)) bump(k); };

function screenOf(): Screen | null {
  if (path === "/") return "home";
  if (path.startsWith("/tree/")) { const t = malangBus.getTree(); return t ? (t.isOwner ? "mine" : "tree") : null; } // 아직 불러오는 중이면 null
  if (path === "/edit") return "edit";
  if (path.startsWith("/malang")) return "play";
  if (path === "/friends") return "friends";
  return /^\/(login|signup|welcome|forgot)/.test(path) ? "join" : null;
}

function flush() {
  if (!Object.keys(add).length) return;
  const body = JSON.stringify({ add });
  add = {};
  void fetch("/api/stat", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
}

function tick() {
  if (document.visibilityState !== "visible" || Date.now() - lastTouch > IDLE) return;
  const s = screenOf();
  if (!s) return;
  if (viewed !== path) { viewed = path; bump(`view:${s}`); }
  bump(`sec:${s}`);
  const total = Number(ss.get("t:sec") ?? 0) + 1;
  ss.set("t:sec", String(total));
  for (const x of STAYS) if (total === x) once(`stay:${x}`);
}

/** 인스타 스토리 링크(?from=insta)로 들어온 방문이면, 그 뒤에 한 일도 따로 세요 */
const INSTA: Partial<Record<Act, Act>> = { write: "iwrite", guestedit: "iedit", guestdone: "ijoin" };

export const track = {
  /** 이 방문에서 이걸 해 봤어요 (한 방문에 한 번만 세요) */
  act(a: Act) {
    once(`act:${a}`);
    const i = INSTA[a];
    if (i && ss.get("from") === "insta") once(`act:${i}`);
  },
  /** 인스타 스토리 링크로 들어온 방문인가요 */
  fromInsta: () => ss.get("from") === "insta",
  screen(p: string) { path = p; viewed = ""; lastTouch = Date.now(); },
  start() {
    if (started) return;
    started = true; lastTouch = Date.now();
    once("visit");
    try {
      if (new URLSearchParams(location.search).get("from") === "insta") { ss.set("from", "insta"); once("act:frominsta"); }
    } catch { /* 괜찮아요 */ }
    const touch = () => { lastTouch = Date.now(); };
    for (const e of ["pointerdown", "pointermove", "keydown", "scroll", "touchmove"]) window.addEventListener(e, touch, { passive: true, capture: true });
    setInterval(tick, 1000);
    setInterval(flush, 30_000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); else touch(); });
    window.addEventListener("pagehide", flush);
  },
};
