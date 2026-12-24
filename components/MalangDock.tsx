"use client";
// 말랑 비서 — 모든 화면 오른쪽 아래에서 따라다녀요 (app/layout.tsx 에 한 번만 들어가서 화면을 옮겨도 이어져요)
// - 처음 온 사람: 말랑산타를 만져 볼 수 있고, 가입하면 데려갈 수 있어요
// - 트리 만들기 → 링크 보내기 → 편지 쓰기를 하나 할 때마다 받은 선물과 '다음 할 일'을 말풍선으로 알려 줘요 (lib/malang.ts MALANG_MISSIONS)
// - 처음 온 사람은 가입 → 트리 꾸미기 → 링크 보내기 를 미션 장면으로 이어 줘요 (openScene, 화면은 components/MalangQuest.tsx)
// - 발밑 ⚙️ 설정 = 친구·꾸미기 / 소리 / 크기·자리·숨기기 / 계정. 이 버튼을 잡고 끌면 말랑이 자리가 옮겨져요
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createMalangEngine, type MalangEngine } from "@/lib/malangEngine";
import { malangSound } from "@/lib/malangSound";
import { addSquish } from "@/lib/malangSquish";
import { malangBgm } from "@/lib/malangBgm";
import MalangVolume, { UiSoundToggle } from "@/components/MalangVolume";
import { QuestScene, type Scene } from "@/components/MalangQuest";
import { track } from "@/lib/track";
import type { Act } from "@/lib/visitKeys";
import { malangBus, useMalangTree, type MalangDid, type ReplyAsk } from "@/lib/malangBus";
import { hasGuestTree } from "@/lib/guestTree";
import { malangHearts } from "@/lib/malangHearts";
import GiftIcon from "@/components/GiftIcon";
import { openDate } from "@/lib/types";
import { loadKakao, sendKakao } from "@/lib/kakaoShare";
import { siteOrigin } from "@/lib/site";
import {
  BASE_ACCS, BASE_FRIENDS, DEFAULT_ACC, EMPTY_METRICS, MALANG_ACCS, MALANG_BOTTOM, MALANG_FRIENDS, MALANG_MISSIONS, malangArt, malangName, missionDone, missionFor, nextMission, rewardName,
  type MalangAcc, type MalangFriend, type MalangMetrics, type MalangMission, type MalangReward,
} from "@/lib/malang";

type Size = "small" | "normal" | "big";
const SIZE_SCALE: Record<Size, number> = { small: 0.75, normal: 1, big: 1.35 };
/** 내가 고른 말랑이 자리: 0~1 비율 (fx 0 = 오른쪽 끝, fy 0 = 맨 아래). 화면 크기가 달라도 비슷한 곳에 있어요 */
type Pos = { fx: number; fy: number };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
type State = { user: string | null; friend: MalangFriend; acc: MalangAcc; metrics: MalangMetrics; friends: MalangFriend[]; accs: MalangAcc[]; kakaoLinked: boolean; replies: ReplyAsk[]; replied: ReplyAsk[]; maybe: ReplyAsk[] };
/** 편지를 써 준 친구 (아이디, 닉네임, 쓴 때) */
type Wrote = { u: string; n: string; t: number };
type Action = { label: string; run?: () => void; href?: string };
/** guide = 다음 할 일·선물 말풍선: 저절로 안 사라지고 ✕ 로 닫아요 */
type Bubble = { text: string; action?: Action; more?: Action; gifts?: MalangReward[]; then?: string; guide?: boolean };
const GUEST: State = { user: null, friend: "mochi", acc: DEFAULT_ACC, metrics: EMPTY_METRICS, friends: BASE_FRIENDS, accs: BASE_ACCS, kakaoLinked: true, replies: [], replied: [], maybe: [] };

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const local = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v === null ? d : (JSON.parse(v) as T); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 괜찮아요 */ } },
};

// ── 말랑이 대사 (학생들이 고쳐 보기 좋은 곳) ──
const FUN = [
  "말랑말랑~", "호호호!", "간지러워 >_<", "쫀득쫀득!", "너무 세게 누르면 찹쌀떡 돼요!", "산타 할아버지 지금 선물 포장 중이래요",
  "루돌프 코가 빨간 이유는… 비밀이에요", "눈사람 친구가 부러워요, 전 안 녹거든요!", "오늘 기분 어때요? 저는 말랑해요",
  "편지 한 통이면 하루가 따뜻해져요", "제 볼 핑크색 예쁘죠?", "쉿, 지금 산타 할아버지가 보고 계실지도…", "띠용!",
];
// ⚙️ 설정창·놀이터를 알려 주는 말 (버튼이 달린 말풍선으로 나와요)
const TIP_SIZE = ["저를 더 크게 보고 싶으면 발밑 ⚙️ 설정에서 크기를 바꿔 봐요!", "너무 크거나 작으면 ⚙️ 설정에서 크기를 고를 수 있어요"];
const TIP_PLAY = ["저를 크~게 마음껏 주무르고 싶으면 말랑 놀이터로 와요!", "말랑 놀이터에 가면 저를 화면 가득 만질 수 있어요 🎮"];
const COAX = "저를 잡아당겨 보세요! 쭈욱 늘어나요"; // 아직 한 번도 안 만져 본 사람에게 (한 방문에 두 번까지)
const COAX_MAX = 2;
const STRETCH = ["으아~ 늘어난다!", "띠용!", "쭈욱~", "놓으면 돌아가요~", "어디까지 늘어나나 볼까요?"];

function ddayLines(d: number) {
  if (d <= 0) return ["메리 크리스마스! 🎄 편지 열어 봐요!", "오늘은 크리스마스! 행복한 하루 보내요"];
  if (d === 1) return ["내일이 크리스마스예요! 두근두근", "크리스마스 이브예요! 양말 걸었어요?"];
  if (d <= 7) return [`크리스마스까지 ${d}일! 거의 다 왔어요`, `D-${d}! 편지 쓸 친구 떠올려 봐요`];
  return [`크리스마스까지 ${d}일 남았어요`, `D-${d}! 천천히 트리 꾸며도 돼요`];
}
function timeLines() {
  const h = new Date().getHours();
  if (h < 6) return ["이렇게 늦게까지 깨 있어요? 쿨쿨…", "새벽 감성… 편지 쓰기 딱 좋네요"];
  if (h < 11) return ["좋은 아침! 오늘도 말랑하게!"];
  if (h < 14) return ["점심은 먹었어요? 전 눈송이 먹었어요"];
  if (h < 18) return ["오후엔 말랑이 한 번 만지고 가요~"];
  return ["저녁엔 따뜻한 코코아가 최고예요", "오늘 하루도 수고했어요!"];
}

// 트리 꾸미기 첫 안내: 말랑이가 화면의 칸을 하나씩 짚어 줘요 (sel = 짚을 칸의 제목 앞부분)
const TOUR = [
  { sel: "🌲 트리 고르기", text: "먼저 트리를 골라요. 파스텔 클레이 트리가 제일 말랑해요!" },
  { sel: "🎨 트리 모양", text: "색 조합이랑 키·너비를 바꿔 봐요. 미리보기에 바로 보여요" },
  { sel: "🌙 배경", text: "트리가 놓일 곳도 골라요. 눈 오는 밤 강력 추천!" },
  { sel: "✨ 효과", text: "전구랑 눈 내리기를 켜면 반짝반짝해져요" },
  { sel: "🎁 방 꾸미기", text: "트리 밑에 선물이랑 소품을 놓아요. 나무에 다는 장식은 친구들이 편지로 달아 줘요!" },
  { sel: ".save-bar", text: "다 꾸몄으면 여기를 눌러 저장! 그럼 이번 미션 완료예요 🎉" },
];
function spot(sel: string) {
  document.querySelectorAll(".malang-spot").forEach((e) => e.classList.remove("malang-spot"));
  if (!sel) return;
  const el = sel.startsWith(".")
    ? document.querySelector(sel)
    : [...document.querySelectorAll("h3")].find((h) => h.textContent?.startsWith(sel))?.closest("section");
  if (!el) return;
  el.classList.add("malang-spot");
  el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
}

export default function MalangDock() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const tree = useMalangTree();
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MalangEngine | null>(null);
  const shownArt = useRef("");
  const [st, setSt] = useState<State>(GUEST);
  const stRef = useRef(st); stRef.current = st;
  const treeRef = useRef(tree); treeRef.current = tree;
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const bubbleRef = useRef(bubble); bubbleRef.current = bubble;
  const [line, setLine] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [size, setSize] = useState<Size>("normal");
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [head, setHead] = useState(160);
  const [msg, setMsg] = useState("");
  const [hearts, setHearts] = useState(true); // 💗 하트 퐁퐁 켜기 (답장 미션 선물)
  const [tour, setTour] = useState<number | null>(null);
  const [bgm, setBgm] = useState({ on: false, title: "" });
  const tourRef = useRef(tour); tourRef.current = tour;
  const [coax, setCoax] = useState(false); // '만져 보세요' 하면서 혼자 말랑말랑 움직이는 중
  const coaxRef = useRef(false); coaxRef.current = coax;
  const carolPending = useRef<(() => void) | null>(null); // '잡아당겨 보세요'를 말하는 중에 캐럴이 켜지면, 다 말한 뒤에 끄는 법을 알려 줘요
  /** 아직 안 만져 본 사람에게 '잡아당겨 보세요' (한 방문에 COAX_MAX 번까지) */
  const coaxNow = () => {
    let n = 0;
    try { n = Number(sessionStorage.getItem("malangCoaxN") ?? 0); if (n >= COAX_MAX) return false; sessionStorage.setItem("malangCoaxN", String(n + 1)); } catch { return false; }
    say(COAX, 7); setCoax(true); track.act("coaxshow");
    return true;
  };
  const firstTouch = useRef(false);
  const [atTop, setAtTop] = useState(true); // 첫 화면(랜딩) 맨 위에선 큰 버튼 위에 서 있다가, 내리면 구석으로 가요
  useEffect(() => {
    if (pathname !== "/") return;
    const onScroll = () => setAtTop(window.scrollY < 200);
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);
  const [scene, setScene] = useState<Scene | null>(null);
  const sceneRef = useRef<Scene | null>(null); // 곧 나올 장면도 들어 있어요 (그동안 다른 말풍선은 쉬어요)
  const [pos, setPos] = useState<Pos | null>(null);
  const [moving, setMoving] = useState(false);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const dockRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; r: number; b: number; on: boolean } | null>(null);
  const dragged = useRef(false);
  const timers = useRef<{ b?: ReturnType<typeof setTimeout>; l?: ReturnType<typeof setTimeout> }>({});
  const onPlayground = pathname.startsWith("/malang");
  const onTree = pathname.startsWith("/tree/");

  const px = Math.round((narrow ? 104 : 150) * SIZE_SCALE[size]);
  // ── 자리: pos 가 없으면 오른쪽 아래(CSS), 있으면 고른 곳. r·b = 화면 오른쪽·아래에서 떨어진 거리(px) ──
  const free = { x: Math.max(1, vp.w - px - 12), y: Math.max(1, vp.h - Math.round(px * 1.1) - 52) };
  const onEdit = pathname === "/edit";
  const placed = vp.w && (pos || onEdit) ? { r: 6 + (pos?.fx ?? 0) * free.x, b: 42 + (pos?.fy ?? 0) * free.y } : null;
  // 트리 화면에선 가운데 아래 큰 버튼을 가리지 않게 살짝 위로
  if (placed && onTree && Math.abs(vp.w - placed.r - px / 2 - vp.w / 2) < 120 + px / 2) placed.b = Math.max(placed.b, narrow ? 150 : 116);
  // 꾸미기 화면에선 옵션 칸과 저장 버튼을 가리지 않게 트리 그림 쪽에만 (PC 는 옵션 칸 왼쪽, 폰은 그림 안)
  if (placed && onEdit) {
    if (vp.w > 820) placed.r = Math.max(placed.r, 352);
    else placed.b = Math.max(placed.b, Math.round(vp.h * 0.48) + 88);
  }
  const pad = placed ? Math.round(Math.min(px * 0.9, placed.r)) : 0; // 오른쪽으로도 늘어날 자리
  const dday = Math.max(0, Math.ceil((openDate().getTime() - Date.now()) / 86400000));

  const show = (b: Bubble | null, sec = 6) => {
    setBubble(b); setLine(null);
    if (timers.current.b) clearTimeout(timers.current.b);
    if (b && !b.guide) timers.current.b = setTimeout(() => setBubble(null), sec * 1000);
  };
  const say = (text: string, sec = 2.2) => {
    setLine(text);
    if (timers.current.l) clearTimeout(timers.current.l);
    timers.current.l = setTimeout(() => setLine(null), sec * 1000);
  };

  // 크기·놀이터 알려 주기 (번갈아 가며)
  const tipTurn = useRef(Math.random() < 0.5);
  const showTip = (kind?: "size" | "play") => {
    const k = kind ?? ((tipTurn.current = !tipTurn.current) ? "size" : "play");
    if (k === "size") show({ text: pick(TIP_SIZE), action: { label: "⚙️ 크기 바꾸기", run: () => setOpen(true) } }, 7);
    else show({ text: pick(TIP_PLAY), action: { label: "🎮 놀이터 가기", href: "/malang" } }, 7);
  };

  // ── 다음 할 일: 지금 단계에서 딱 하나만, 바로 누를 수 있는 버튼과 함께 ──
  const actionFor = (m: MalangMission): Action => {
    const s = stRef.current, t = treeRef.current;
    if (!s.user || m.id === "signup") return { label: "🎄 내 트리 만들기", href: "/edit" }; // 가입은 다 꾸미고 저장할 때
    // 트리가 있어야 링크도 보낼 수 있어요
    if (m.id === "tree" || ((m.id === "share" || m.id === "receive1") && !s.metrics.tree)) return { label: "🎨 트리 꾸미기", href: "/edit" };
    if (m.id === "reply1") return s.replies[0] ? replyAction(s.replies[0]) : s.maybe.length ? inboxAction() : { label: "🔗 링크 더 보내기", run: () => router.push(`/tree/${s.user}?share=1`) };
    if (m.id === "write1") return t && !t.isOwner && t.onWrite ? { label: "💌 편지 쓰기", run: () => treeRef.current?.onWrite?.() } : { label: m.todo, href: "/friends" };
    return { label: m.todo, run: () => { const o = treeRef.current; if (o?.isOwner && o.onShare) o.onShare(); else router.push(`/tree/${s.user}?share=1`); } };
  };
  const showGuide = (m: MalangMission | null = nextMission(stRef.current.metrics)) => {
    if (!m) return false;
    show({ text: m.hint, action: actionFor(m), guide: true });
    return true;
  };
  /** 화면을 옮겼을 때: 같은 안내는 접속할 때마다 한 번만 (안내가 필요 없는 화면은 건너뛰어요) */
  const guideOnce = () => {
    const s = stRef.current, t = treeRef.current, m = nextMission(s.metrics);
    if (!s.user || !m || tourRef.current !== null || sceneRef.current) return false;
    if (/^\/(edit|login|signup|welcome|forgot|account|admin)/.test(location.pathname)) return false;
    if (t && !t.isOwner && m.id !== "write1") return false; // 남의 트리에선 편지부터 쓰게 둬요
    try {
      const k = `malangGuide:${m.id}`;
      if (sessionStorage.getItem(k)) return false;
      sessionStorage.setItem(k, "1");
    } catch { return false; }
    // 휴대폰 트리 화면에는 같은 일을 하는 큰 버튼이 이미 있어요 → 트리를 가리지 않게 짧은 말만
    if (t && matchMedia("(max-width: 600px)").matches) {
      const short = !t.isOwner ? `${t.ownerNickname}님에게 편지 한 통 어때요? 💌`
        : m.id === "share" ? "링크를 보내면 말랑 친구 3명이 와요!" : m.id === "receive1" ? "링크를 보내면 편지가 와요 💌" : "";
      if (short) { say(short, 4); return true; }
    }
    return showGuide(m);
  };

  // ── 첫 여행 장면 (가입 → 트리 → 링크) ──
  const closeScene = () => { sceneRef.current = null; setScene(null); };
  /** act = 화면에 실제로 떴을 때 셀 이름 (lib/visitKeys.ts) */
  const openScene = (s: Scene, delay = 0, act?: Act) => {
    sceneRef.current = s; setBubble(null); setLine(null);
    setTimeout(() => { if (sceneRef.current === s) { setScene(s); malangSound.ui(); if (act) track.act(act); } }, delay);
  };
  /** 열려 있는 창의 글자만 바꿔요 (다시 열리는 효과 없이) */
  const setSceneNow = (s: Scene) => { sceneRef.current = s; setScene(s); };
  const tourKey = () => `malangTourDone:${stRef.current.user}`;
  const startTour = () => { setHidden(false); local.set("malangHidden", false); setTour(0); };
  /** 트리가 아직 없는 사람이 꾸미기 화면에 왔을 때: 처음이면 큰 장면부터, 보던 중이면 안내를 이어서 */
  const beginEdit = () => {
    const s = stRef.current;
    if (!s.user || s.metrics.tree || local.get(tourKey(), false) || sceneRef.current || tourRef.current !== null) return;
    // 가입 전에 꾸민 트리를 지금 저장하는 중이면 안내하지 않아요 (곧 내 트리로 가요. 편지 쓴 기록도 '트리 완성!'에서 물어봐요)
    if (hasGuestTree() || local.get<string | null>("malangJustBuilt", null) === s.user) return;
    const startKey = `malangQuestStart:${s.user}`;
    if (local.get(startKey, false)) return startTour();
    const reply = local.get<string | null>("malangReplyName", null); // 답장을 부탁해 둔 친구
    const w = reply ? null : wroteTo(); // 편지는 썼는데 아직 답장 부탁은 안 한 친구 → 여기서 한 번 더 물어봐요
    local.set("malangWroteTo", null);
    const go = () => { local.set(startKey, true); closeScene(); startTour(); };
    openScene({
      done: 1, title: reply || w ? "이제 내 트리 차례예요!" : "첫 미션 완료! 반가워요",
      text: reply ? `트리를 다 꾸미면 ${reply}님에게 답장해 달라고 알려 줄게요. 어떻게 꾸미는지는 제가 하나씩 짚어 줄게요!`
        : w ? `${w.n}님의 답장도 받을까요? 트리를 다 꾸미면 ${w.n}님에게 내 트리를 알려 줄게요. 꾸미는 건 제가 하나씩 짚어 줄게요!`
        : "다음 미션은 내 트리 꾸미기! 제가 하나씩 짚어 줄게요. 다 만들면 진저쿠키가 놀러 와요.",
      gifts: [...s.friends.filter((f) => !BASE_FRIENDS.includes(f)).map((id) => ({ kind: "friend" as const, id })), ...s.accs.filter((a) => !BASE_ACCS.includes(a)).map((id) => ({ kind: "acc" as const, id }))],
      main: w ? { label: "💌 답장도 받고 꾸미기", run: () => { track.act("replyask"); void sendAsk(w).then((ok) => { if (ok) local.set("malangReplyName", w.n); }); go(); } }
        : { label: "🎨 말랑이랑 같이 꾸미기", run: go },
      later: { label: "혼자 꾸며 볼래요", run: () => { local.set(startKey, true); local.set(tourKey(), true); closeScene(); } },
    }, 700);
  };

  // ── 답장 받기: 편지를 써 준 사람이 자기 트리를 만들게 이끄는 길 ──
  /** 로그인 안 하고 편지를 써 준 친구 (하루 동안 기억) */
  const wroteTo = () => { const w = local.get<Wrote | string | null>("malangWroteTo", null); return w && typeof w === "object" && Date.now() - w.t < 864e5 ? w : null; };
  /** 그 친구에게 '답장해 주세요' 알리기 (트리를 완성해야 친구에게 보여요). 인터넷이 끊겼으면 null */
  const sendAsk = async (w: Wrote): Promise<boolean | null> => {
    const r = await fetch("/api/friends", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: w.u }) }).catch(() => null);
    return r ? r.ok : null;
  };
  /** 나를 기다리는 친구 트리로 가서 편지 창 열기 */
  const replyAction = (r: { username: string; nickname: string }): Action => ({ label: `💌 ${r.nickname}님에게 답장`, run: () => { track.act("reply"); router.push(`/tree/${r.username}?write=1`); } });
  /** 내 편지함 열기 */
  const inboxAction = (): Action => ({ label: "📬 편지함 보기", run: () => { const o = treeRef.current; if (o?.isOwner && o.onInbox) o.onInbox(); else router.push(`/tree/${stRef.current.user}?inbox=1`); } });
  /** 가입하러 가기. 누르면 '답장 받기'를 고른 거예요 → 가입하면 load() 가 친구에게 알려 줘요 */
  const askAction = (w: Wrote): Action => ({ label: "💌 답장 받을 트리 만들기", run: () => {
    track.act("replyask"); local.set("malangReply", { ...w, t: Date.now() }); closeScene(); router.push("/edit"); // 먼저 꾸미고, 저장할 때 가입
  } });

  // 편지를 쓴 사람이 같은 트리에 편지 쓸 친구를 불러요 (단톡에 "나 썼어, 너도 써")
  // 카톡 친구 고르기 → 휴대폰 공유창 → 링크 복사 순서로. 어떻게 보냈는지 알려 줘요 (못 보냈으면 null)
  const invite = async (w: { u: string; n: string }): Promise<"sent" | "copied" | null> => {
    track.act("invite");
    const url = `${siteOrigin()}/tree/${encodeURIComponent(w.u)}?from=invite`;
    const text = `나 ${w.n}님 트리에 크리스마스 편지 달았어 🎄 너도 하나 달아 줘! 가입 없이 1분이면 돼`;
    if (sendKakao({ nickname: w.n, url })) { track.act("invited"); return "sent"; }
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: "메리 트리스마스", text, url }); track.act("invited"); return "sent"; } catch { return null; }
    }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); } catch { return null; }
    track.act("invited");
    if (!sceneRef.current) say("🔗 링크를 복사했어요! 단톡방에 붙여넣기 해 주세요", 4);
    return "copied";
  };
  const inviteLabel = (n: string) => `📣 ${n}님에게 편지 쓸 친구 부르기`;

  // 지금 화면에 맞는 말 한마디
  const contextLine = () => {
    const s = stRef.current, t = treeRef.current;
    const pool: string[] = [...ddayLines(dday), ...timeLines()];
    if (!s.user) pool.push("가입하면 저를 데려갈 수 있어요!", "저 말고도 친구가 5명 더 있어요. 궁금하죠?");
    if (t?.isOwner) pool.push(t.letterCount ? `벌써 편지가 ${t.letterCount}통! 인기쟁이네요` : "링크를 보내면 친구들이 편지를 달아 줘요", "빨간 옷 입은 분이 편지를 달고 갔던데... 누구였을까요? 🎅");
    if (t && !t.isOwner) pool.push(`${t.ownerNickname}에게 편지 한 통 어때요?`, "장식에 마우스를 올리면 누가 썼는지 보여요");
    if (pathname === "/edit") pool.push("트리 진짜 예쁘다~", "트리 밑에 선물 상자 놓아 봐요!");
    if (pathname === "/friends") pool.push("친구 트리에 편지 써 주면 엄청 좋아할 거예요");
    return pick(pool);
  };

  // ── 내 말랑 정보 불러오기 + 새로 열린 것 알려 주기 ──
  // did = 방금 한 일 (편지 쓰기·링크 보내기). 선물이 없어도 다음 할 일은 꼭 알려 줘요
  const load = async (did?: MalangDid) => {
    const d = await fetch("/api/malang", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (!d && !(did?.kind === "wrote" && !stRef.current.user)) return; // 방금 편지를 쓴 손님이면 연결이 잠깐 끊겨도 답장 안내는 보여 줘요
    if (!d?.user) {
      setSt(GUEST); stRef.current = GUEST; malangHearts.setUnlocked(false); malangBus.setMine(null);
      if (did?.kind === "wrote") {
        const w: Wrote = { u: did.user, n: did.to, t: Date.now() };
        local.set("malangWroteTo", w);
        const ask = askAction(w);
        loadKakao();
        const extra = { label: inviteLabel(w.n), run: () => { void invite(w).then((how) => { if (how && sceneRef.current) setSceneNow({ ...sceneRef.current, extra: { label: how === "copied" ? "✓ 링크 복사! 단톡방에 붙여넣기 해요" : "✓ 보냈어요! 또 부르기", run: () => void invite(w) } }); }); } };
        openScene({
          done: 0, title: `${w.n}님 답장도 받아 볼래요?`, extra,
          text: `편지는 잘 달렸어요! ${(() => { const c = treeRef.current?.letterCount; return c && c > 1 ? `${w.n}님 트리엔 벌써 편지가 ${c}통이에요. ` : ""; })()}${dday > 0 ? `크리스마스까지 ${dday}일! ` : ""}지금 내 트리를 만들면 ${w.n}님의 답장도, 다른 친구들 편지도 받을 수 있어요. 가입은 다 꾸민 다음에 해도 돼요.`,
          main: { label: ask.label, run: ask.run! },
          later: { label: "트리 더 구경할래요", run: () => { closeScene(); show({ text: `${w.n}님의 답장을 받고 싶어지면 여기를 눌러요!`, action: ask, guide: true }); } },
        }, 1100, "replyshow"); // 방금 단 장식이 먼저 보이게 잠깐 기다려요
      }
      return;
    }
    // 가입 전에 '답장 받을 트리 만들기'를 눌렀으면 이제 그 친구에게 알려요 (트리를 완성해야 친구에게 보여요)
    const want = local.get<Wrote | null>("malangReply", null);
    if (want) {
      local.set("malangReply", null);
      const ok = Date.now() - want.t < 864e5 && want.u !== d.user ? await sendAsk(want) : false;
      if (ok === null) local.set("malangReply", want); // 다음에 다시
      else if (ok) {
        local.set("malangWroteTo", null);
        // 방금 트리를 만들어서 곧 '내 트리 완성!'이 뜨면 거기서 알려 줘요 (말풍선은 창에 가려요)
        if (d.metrics.tree && local.get<string | null>("malangJustBuilt", null) !== d.user) setTimeout(() => say(`${want.n}님에게 답장해 달라고 알렸어요!`, 4), 1500);
        else local.set("malangReplyName", want.n);
      }
    }
    const next: State = { user: d.user, friend: d.friend, acc: d.acc, metrics: d.metrics, friends: d.unlockedFriends, accs: d.unlockedAccs, kakaoLinked: d.kakaoLinked !== false, replies: d.replies ?? [], replied: d.replied ?? [], maybe: d.maybe ?? [] };
    // 방금 쓴 편지가 답장이었으면 → 다음으로 기다리는 친구까지 바로 이어 줘요
    const answered = did?.kind === "wrote" && stRef.current.replies.some((x) => x.username === did.user);
    const nextAsk = answered ? next.replies[0] : undefined;
    const nextText = nextAsk && `다음은 ${nextAsk.nickname}님이 답장을 기다려요!${next.replies.length > 1 ? ` (${next.replies.length}명 남았어요)` : ""}`
      || (answered && next.maybe.length ? `답장할 수 있는 친구가 ${next.maybe.length}명 더 있어요!` : undefined);
    const nextAct = nextAsk ? replyAction(nextAsk) : nextText ? inboxAction() : undefined;
    stRef.current = next; malangBus.setMine(next.user ? { user: next.user, metrics: next.metrics, replies: next.replies, replied: next.replied, maybe: next.maybe } : null);
    malangHearts.setUnlocked(next.metrics.replied > 0);
    // 창(편지·공유)이 열려 있으면 나중에 알려 줘요
    if (!did && document.querySelector(".modal-bg")) { setSt(next); return; }
    const seenKey = `malangSeen:${d.user}`;
    // 가입 전에 꾸민 트리를 가입하자마자 저장했으면: 말랑이가 처음 보는 사람이어도 '트리 완성!'을 축하해요
    const built = local.get<string | null>("malangJustBuilt", null) === d.user && next.metrics.tree > 0;
    if (built) local.set("malangJustBuilt", null);
    const seen0 = local.get<string[] | null>(seenKey, null);
    const seen = built ? (seen0 ?? [...BASE_FRIENDS.map((f) => "f:" + f), ...BASE_ACCS.map((a) => "a:" + a), "m:signup"]).filter((k) => k !== "m:tree") : seen0;
    const doneIds = MALANG_MISSIONS.filter((m) => missionDone(m, next.metrics)).map((m) => "m:" + m.id);
    const now = [...next.friends.map((f) => "f:" + f), ...next.accs.map((a) => "a:" + a), ...doneIds];
    const nm = nextMission(next.metrics);
    let told = false;
    if (seen) {
      // 새로 열린 것들을 한 번에 알려 줘요 (공유하면 친구 3명이 우르르!) → 이어서 다음 할 일 버튼
      const fs = next.friends.filter((f) => !seen.includes("f:" + f)), as = next.accs.filter((a) => !seen.includes("a:" + a));
      const knowsMissions = seen.some((k) => k.startsWith("m:")); // 예전 기록엔 미션이 없어요 → 이미 한 미션으로 축하하지 않게
      const firstLetter = knowsMissions && doneIds.includes("m:receive1") && !seen.includes("m:receive1");
      const justDone = (id: string) => knowsMissions && doneIds.includes("m:" + id) && !seen.includes("m:" + id);
      const gifts: MalangReward[] = [...fs.map((id) => ({ kind: "friend" as const, id })), ...as.map((id) => ({ kind: "acc" as const, id })), ...(justDone("reply1") ? [{ kind: "fx" as const, id: "hearts" as const }] : [])];
      if (justDone("share")) {
        openScene({
          done: 3, title: "내 트리 준비 끝!", gifts,
          text: "링크를 보냈으니 이제 편지를 기다려요. 편지가 오면 제가 알려 줄게요. 크리스마스에 다 같이 열어 봐요!",
          main: { label: "🧸 새 친구로 바꿔 보기", run: () => { closeScene(); setHidden(false); setOpen(true); } },
          later: { label: "내 트리 볼래요", run: () => { closeScene(); if (nm?.id === "write1") showGuide(nm); } },
        }, 300);
        told = true;
      } else if (justDone("tree") && !next.metrics.shared) {
        const reply = local.get<string | null>("malangReplyName", null); local.set("malangReplyName", null);
        const w = reply ? null : wroteTo(); // 편지는 썼는데 답장 부탁은 아직 안 한 친구 → 여기서 한 번 더 물어봐요
        const shareNow = () => actionFor(MALANG_MISSIONS.find((m) => m.id === "share")!).run?.();
        openScene({
          done: 2, title: "내 트리 완성!", gifts,
          text: `${reply ? `${reply}님에게 답장해 달라고 알렸어요. 다른 친구들에게도 링크를 보내 볼까요?` : w ? `편지를 써 준 ${w.n}님에게도 내 트리를 알려서 답장을 받아 볼까요?` : "이제 링크만 보내면 돼요! 친구들이 편지를 달아 줄 거예요."} 링크를 보내면 말랑 친구 3명이 한꺼번에 놀러 와요.`,
          main: w ? { label: `💌 ${w.n}님에게 답장 부탁하기`, run: () => {
              track.act("replyask"); local.set("malangWroteTo", null); closeScene();
              void sendAsk(w).then((ok) => show(ok ? { text: `${w.n}님에게 답장해 달라고 알렸어요! 다른 친구들에게도 링크를 보내 볼까요?`, action: { label: "🔗 링크 보내기", run: shareNow }, guide: true }
                : { text: "알리지 못했어요. 인터넷을 확인하고 편지함에서 다시 해 주세요." }));
            } }
            : { label: "🔗 친구에게 링크 보내기", run: () => { closeScene(); shareNow(); } },
          later: { label: "트리 먼저 구경할래요", run: closeScene },
        }, 1600); // 완성한 트리를 먼저 보여 줘요
        told = true;
      } else if (gifts.length) {
        const names = fs.map(malangName);
        const who = names.length > 1 ? `${names.length}명이 한꺼번에 놀러 왔어요!` : names.length ? "새 친구가 놀러 왔어요!" : as.length ? "새 꾸미기가 열렸어요!" : "이제 저를 만지면 하트가 퐁퐁 나와요!";
        const lead = answered ? "답장을 달았어요!" : did?.kind === "wrote" ? "편지를 달았어요!" : did?.kind === "shared" ? "링크를 보냈어요!" : "선물이에요!";
        engineRef.current?.bounce(0.18);
        show({
          text: `🎉 ${lead} ${who}`, guide: true,
          gifts,
          then: nextText ?? nm?.hint, action: nextAct ?? (nm ? actionFor(nm) : undefined),
          more: fs.length || as.length ? { label: "바꿔 보기", run: () => setOpen(true) } : undefined,
        });
        told = true;
      } else if (firstLetter && !did) {
        engineRef.current?.bounce(0.18);
        show({ text: "🎉 첫 편지가 왔어요! 크리스마스에 열어 봐요 💌", action: nm ? actionFor(nm) : undefined, guide: true });
        told = true;
      }
    }
    if (did && !told && !sceneRef.current) {
      engineRef.current?.bounce(0.14);
      if (answered) show(nextText ? { text: `답장을 달았어요! ${nextText}`, action: nextAct, guide: true }
        : { text: "답장을 달았어요! 기다리던 친구에게 모두 답장했어요 🎉", action: { label: "🏠 내 트리로", href: `/tree/${d.user}` }, guide: true });
      else if (did.kind === "wrote") { loadKakao(); show({ text: `편지를 달았어요! ${did.to}님 트리에 편지 쓸 친구도 불러 볼까요? 오늘이 마지막 날이에요 💌`, action: { label: inviteLabel(did.to), run: () => void invite({ u: did.user, n: did.to }) }, guide: true }); }
      else show({ text: nm && nm.id !== "receive1" ? `링크를 보냈어요! ${nm.hint}` : "링크를 보냈어요! 편지가 오면 제가 알려 줄게요 💌", action: nm && nm.id !== "receive1" ? actionFor(nm) : undefined, guide: true });
      told = true;
    }
    // 회원인데 트리가 아직 없으면: 트리가 있어야 답장이 온다고 알려 줘요
    if (did?.kind === "wrote" && did.reply && !next.metrics.tree) {
      local.set("malangReplyName", did.to); sessionStorage.setItem("malangNoTree", "1"); // 같은 방문에 또 묻지 않게
      openScene({
        done: 1, title: `${did.to}님 답장도 받아야죠!`,
        text: `편지는 잘 달렸어요! 답장을 받으려면 내 트리가 있어야 해요. 트리를 다 꾸미면 ${did.to}님에게 알려 줄게요.`,
        gifts: seen ? [...next.friends.filter((x) => !seen.includes("f:" + x)).map((id) => ({ kind: "friend" as const, id })), ...next.accs.filter((x) => !seen.includes("a:" + x)).map((id) => ({ kind: "acc" as const, id }))] : [],
        main: { label: "💌 답장 받을 트리 만들기", run: () => { track.act("replyask"); closeScene(); router.push("/edit"); } },
        later: { label: "나중에 할래요", run: closeScene },
      }, 1100, "replyshow");
      told = true;
    }
    // 답장을 부탁하고 가입했는데 트리를 안 만들었으면: 들어올 때마다(한 번 방문에 한 번) 다시 알려 줘요. 트리가 없으면 주인에게 부탁이 안 보여요
    const asked: string[] = d.asked ?? [];
    if (asked.length && !next.metrics.tree && !told && !sceneRef.current && tourRef.current === null && !sessionStorage.getItem("malangNoTree")
      && !["/edit", "/signup", "/login", "/welcome", "/forgot"].includes(location.pathname)) {
      sessionStorage.setItem("malangNoTree", "1");
      local.set("malangReplyName", asked[0]);
      const who = asked.length > 1 ? `${asked[0]}님 등 ${asked.length}명` : `${asked[0]}님`;
      openScene({
        done: 1, title: `${who}의 답장, 아직 못 받았어요!`,
        text: `답장을 받으려면 내 트리가 있어야 해요. 트리만 꾸미면 ${who}에게 "답장해 주세요"라고 바로 알려 줄게요. 1분이면 돼요!`,
        main: { label: "💌 트리 만들고 답장 받기", run: () => { track.act("replyask"); closeScene(); router.push("/edit"); } },
        later: { label: "나중에 할래요", run: closeScene },
      }, 900, "replynotree");
      told = true;
    }
    // 편지를 써 준 친구가 답장을 기다리면 큰 창으로 한 번 꼭 보여 줘요 (말랑이를 숨겨 놔도 나와요). 창을 닫아야 '봤어요'로 적고, 편지함에는 계속 있어요
    const askKey = `malangReplySeen:${d.user}`;
    const known = local.get<string[]>(askKey, []).filter((u) => next.replies.some((x) => x.username === u)); // 답장한 사람은 빼서, 다음에 또 부탁하면 다시 보이게
    local.set(askKey, known);
    const waiting = next.replies.filter((x) => !known.includes(x.username));
    if (waiting.length && !told && !sceneRef.current && tourRef.current === null && ["/", "/friends", `/tree/${d.user}`].includes(location.pathname)) {
      const who = waiting[0], seenIt = () => { local.set(askKey, next.replies.map((x) => x.username)); closeScene(); };
      openScene({
        title: `${who.nickname}님이 답장을 기다려요!`,
        text: `나에게 편지를 써 준 ${who.nickname}님도 트리가 생겼어요. ${waiting.length > 1 ? `${waiting.length - 1}명이 더 기다리고 있어요. ` : ""}답장을 장식으로 달아 주면 정말 좋아할 거예요!${next.metrics.replied ? "" : " 첫 답장을 쓰면 저를 만질 때 하트가 퐁퐁 나와요."}`,
        gifts: next.metrics.replied ? undefined : [{ kind: "fx", id: "hearts" }],
        main: { label: "💌 답장 쓰기", run: () => { seenIt(); replyAction(who).run!(); } },
        later: { label: "나중에 쓸래요 (편지함에 있어요)", run: seenIt },
      }, 900, "replywait");
    }
    // 로그인 없이 쓴 편지인데 이름이 같은 회원을 찾았으면 한 번만 알려 줘요 (맞는지는 편지함에서 직접 골라요)
    const maybeKey = `malangMaybeSeen:${d.user}`, oldMaybe = local.get<string[]>(maybeKey, []);
    const found = next.maybe.filter((x) => !oldMaybe.includes(x.username));
    if (found.length && !told && !sceneRef.current && tourRef.current === null && ["/", "/friends", `/tree/${d.user}`].includes(location.pathname)) {
      const who = found[0], seenIt = () => { local.set(maybeKey, next.maybe.map((x) => x.username)); closeScene(); };
      openScene({
        title: "답장해 볼까요?",
        text: `편지를 써 준 ${found.length > 1 ? `${who.nickname}님 등 ${found.length}명과` : `${who.nickname}님과`} 이름이 같은 트리를 찾았어요. 그 친구가 맞는지 보고 답장을 달아 주세요!${next.metrics.replied ? "" : " 첫 답장을 쓰면 저를 만질 때 하트가 퐁퐁 나와요."}`,
        gifts: next.metrics.replied ? undefined : [{ kind: "fx", id: "hearts" }],
        main: { label: "📬 편지함 보기", run: () => { seenIt(); inboxAction().run!(); } },
        later: { label: "나중에 볼래요 (편지함에 있어요)", run: seenIt },
      }, 900, "replymaybe");
    }
    // 크리스마스 전날(편지가 열리기 24시간 전부터): 트리 주인에게 하루 한 번 "마지막으로 한 번 더 알리기" (편지 = 링크를 본 친구 수라서)
    const opensAt = openDate().getTime(), nowMs = Date.now();
    const forced = process.env.NODE_ENV !== "production" && new URLSearchParams(location.search).has("lastcall"); // 개발에서 미리 보기
    const lastKey = `malangLastCall:${d.user}`, today = new Date(nowMs + 9 * 3600_000).toISOString().slice(0, 10);
    if (next.metrics.tree && (forced || (nowMs >= opensAt - 86400_000 && nowMs < opensAt)) && local.get<string>(lastKey, "") !== today
      && !told && !sceneRef.current && tourRef.current === null && ["/", "/friends", `/tree/${d.user}`].includes(location.pathname)) {
      const n = next.metrics.received, seenIt = () => { local.set(lastKey, today); closeScene(); };
      openScene({
        title: n ? `친구 편지 ${n}통이 내일 열려요! 🎄` : "내일이 크리스마스예요! 🎄",
        text: `${n ? `벌써 친구 편지가 ${n}통 달렸어요. ` : "아직 편지가 없어요. "}오늘이 편지를 받을 수 있는 마지막 날이에요! 지금 한 번 더 알리면 크리스마스 아침에 더 많은 편지를 열어 볼 수 있어요.`,
        main: { label: "📣 친구들에게 한 번 더 알리기", run: () => { track.act("lastcall"); seenIt(); const o = treeRef.current; if (o?.isOwner && o.onShare) o.onShare(); else router.push(`/tree/${d.user}?share=1`); } },
        later: { label: "괜찮아요", run: seenIt },
      }, 900, "lastcallshow");
    }
    local.set(seenKey, now);
    setSt(next);
  };

  // 처음: 내 기기 설정, 친구 링크(?ref=) 기억, 내 말랑 불러오기
  useEffect(() => {
    setMuted(malangSound.muted); setHearts(malangHearts.on);
    setSize(local.get<Size>("malangSize", "normal"));
    setHidden(local.get("malangHidden", false));
    setPos(local.get<Pos | null>("malangPos", null));
    const onVp = () => setVp({ w: document.documentElement.clientWidth, h: window.innerHeight });
    onVp(); window.addEventListener("resize", onVp);
    const mq = matchMedia("(max-width: 600px)");
    const onMq = () => setNarrow(mq.matches);
    onMq(); mq.addEventListener("change", onMq);
    const onRefresh = () => void load();
    const onDid = (e: Event) => void load((e as CustomEvent<MalangDid>).detail);
    window.addEventListener("malang:did", onDid);
    const onSay = (e: Event) => say(String((e as CustomEvent).detail ?? ""), 2.6);
    window.addEventListener("malang:refresh", onRefresh);
    window.addEventListener("malang:say", onSay);
    window.addEventListener("focus", onRefresh);
    const unBgm = malangBgm.subscribe((on, title) => setBgm({ on, title }));
    // 캐럴: 브라우저는 사람이 화면을 만지기 전엔 소리를 막아요 → 처음 누를 때 아주 작게 시작 (직접 끈 사람은 안 틀어요)
    // 폰은 pointerdown 이 아니라 손을 뗄 때(pointerup·touchend·click)만 소리를 허락해요
    const GESTURES = ["pointerup", "touchend", "click", "keydown"] as const;
    const stopListen = () => GESTURES.forEach((g) => window.removeEventListener(g, resume, true));
    const resume = () => { if (!malangBgm.wanted || malangBgm.on) return stopListen(); malangBgm.start(); track.act("musicauto");
      // 갑자기 소리가 나면 놀라니까, 말랑이가 제일 먼저 끄는 법부터 알려 줘요 (다른 창이 떠 있으면 그 창이 먼저)
      // 편지 쓰기 같은 창이 열려 있으면 말풍선이 창 뒤에 가려져요 → 창을 닫을 때까지 기다렸다가 알려 줘요 (최대 2분)
      const carolTip = (tries = 0): void => {
        if (!malangBgm.on) return;
        if (sceneRef.current || document.querySelector(".modal-bg")) { if (tries < 80) setTimeout(() => carolTip(tries + 1), 1500); return; }
        show({ text: "🎵 크리스마스 캐럴을 작게 틀었어요! 시끄러우면 바로 끌 수 있어요", action: { label: "⏸ 캐럴 끄기", run: () => { track.act("musicoff"); malangBgm.set(false); say("껐어요! ⚙️설정에서 다시 틀 수 있어요", 3); } }, more: { label: "⚙️ 소리 조절", run: () => setOpen(true) } }, 8);
      };
      // '잡아당겨 보세요'를 말하는 중이면 그 말을 덮지 않고, 다 말하거나 만져 본 뒤에 알려 줘요
      setTimeout(() => { if (coaxRef.current) carolPending.current = carolTip; else carolTip(); }, 400);
    };
    GESTURES.forEach((g) => window.addEventListener(g, resume, true));
    return () => {
      unBgm(); stopListen();
      mq.removeEventListener("change", onMq);
      window.removeEventListener("resize", onVp);
      window.removeEventListener("malang:refresh", onRefresh);
      window.removeEventListener("malang:did", onDid);
      window.removeEventListener("malang:say", onSay);
      window.removeEventListener("focus", onRefresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 화면이 바뀔 때마다: 진행도 다시 확인 + 가끔 한마디
  const firstPage = useRef(true);
  useEffect(() => {
    const ref = new URLSearchParams(location.search).get("ref");
    if (ref && /^[a-z0-9_]{3,20}$/.test(ref)) local.set("malangRef", { u: ref, t: Date.now() });
    closeScene();
    const loaded = load();
    setOpen(false); setMoving(false); setCoax(false);
    setBubble((b) => (b?.guide ? null : b)); // 앞 화면에서 하던 안내는 접어요
    if (tourRef.current !== null && pathname !== "/edit") { setTour(null); spot(""); }
    if (pathname === "/edit") void loaded.then(() => { if (location.pathname === "/edit") beginEdit(); });
    // 접속하고 첫 화면은 아래 '첫 인사'가 맡아요 (새로고침이면 인사를 이미 했으니 안내를 이어 가요)
    let greeted = false;
    try { greeted = !!sessionStorage.getItem("malangHello"); } catch { /* 괜찮아요 */ }
    if (firstPage.current) { firstPage.current = false; if (!greeted) return; }
    // 다음 할 일이 있으면 그것부터, 없으면 가끔 한마디
    const here = pathname, r = Math.random();
    void loaded.then(() => setTimeout(() => {
      if (location.pathname !== here || bubbleRef.current?.guide || tourRef.current !== null || sceneRef.current || document.querySelector(".modal-bg")) return;
      if (guideOnce()) return;
      if (/^\/(login|signup|welcome|forgot|account|edit|admin)/.test(here)) return; // 입력하는 화면에선 아무 말이나 띄워서 칸을 가리지 않아요
      if (!local.get("malangTouched", false) && coaxNow()) return; // 아직 안 만져 봤으면 화면을 옮길 때 한 번 더
      if (r < 0.3) say(contextLine(), 3);
      else if (r < 0.4) showTip();
    }, 700));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // 말랑 엔진 (숨기기·놀이터가 아니면 한 번 만들어 계속 써요)
  const active = !hidden && !onPlayground;
  useEffect(() => {
    if (!active) return;
    const engine = createMalangEngine(hostRef.current!, {
      anchor: "corner",
      size: px,
      pad,
      onGrab: () => {
        setCoax(false);
        if (!local.get("malangTouched", false)) { local.set("malangTouched", true); firstTouch.current = true; setLine(null); }
      },
      onStretch: () => say(pick(STRETCH)),
      onRelease: (moved) => {
        addSquish(!!stRef.current.user); track.act("malang"); malangHearts.pop();
        const n = (local.get("malangToday", { d: "", n: 0 }) as { d: string; n: number });
        const today = new Date().toDateString(), cnt = n.d === today ? n.n + 1 : 1;
        local.set("malangToday", { d: today, n: cnt });
        if (cnt === 10 || cnt === 50 || cnt === 100) { say(`오늘 ${cnt}번째 말랑이에요! 🎉`, 2.6); return; }
        if (tourRef.current !== null) return;
        // '잡아당겨 보세요'를 보고 만졌으면, 미뤄 둔 캐럴 끄는 법부터 알려 줘요 (다른 안내는 다음에 만질 때)
        if (carolPending.current) { const f = carolPending.current; carolPending.current = null; firstTouch.current = false; setTimeout(f, 900); return; }
        // 태어나서 처음 만졌을 때: 늘릴 수도 있다는 걸 알려 줘요
        if (firstTouch.current) { firstTouch.current = false; if (!moved) { say("말랑하죠? 쭉 잡아당겨도 돼요!", 3.2); return; } }
        // 소리는 처음에 꺼져 있어요 → 세 번쯤 만져 본 사람에게 딱 한 번만 켤 수 있다고 알려 줘요
        if (cnt >= 3 && malangSound.muted && !bubbleRef.current?.guide && !local.get("malangTipSound", false)) {
          local.set("malangTipSound", true);
          show({ text: "만지면 말랑한 소리도 나요. 켜 볼까요?", action: { label: "🔊 소리 켜기", run: () => { malangSound.setMuted(false); setMuted(false); malangSound.press(); } } }, 7);
          return;
        }
        // 오늘 처음 5번 만지면 놀이터를, 처음 크게 늘이면 크기 바꾸기를 알려 줘요
        if (cnt === 5) { showTip("play"); return; }
        if (moved) {
          if (!local.get("malangTipStretch", false)) { local.set("malangTipStretch", true); showTip("size"); }
          return;
        }
        // 다음 할 일 말풍선이 떠 있으면 가리지 않아요
        if (bubbleRef.current?.guide) return;
        const r = Math.random();
        if (stRef.current.user && r < 0.2 && showGuide()) return;
        if (r < 0.45) say(pick(FUN));
        else if (r < 0.75) say(contextLine(), 3);
        else if (r < 0.9) showTip();
      },
    });
    engineRef.current = engine;
    const s = stRef.current;
    shownArt.current = `${s.friend}_${s.acc}`;
    engine.setArt(malangArt(s.friend, s.acc), MALANG_BOTTOM[s.friend]).then(() => setHead(engine.headHeight())).catch(() => {});
    // 첫 인사 (세션마다 한 번)
    let hello: ReturnType<typeof setTimeout> | undefined, coaxing: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!sessionStorage.getItem("malangHello")) {
        sessionStorage.setItem("malangHello", "1");
        hello = setTimeout(() => {
          const st0 = stRef.current, t = treeRef.current;
          if (bubbleRef.current?.guide || tourRef.current !== null || sceneRef.current || document.querySelector(".modal-bg")) return;
          const w = st0.user ? null : wroteTo();
          if (!st0.user && hasGuestTree() && !/^\/(edit|login|signup|welcome|forgot)/.test(location.pathname)) // 가입 전에 꾸미다 저장 안 하고 나갔던 손님
            openScene({ title: "꾸미던 트리가 기다리고 있어요! 🎄", text: `지난번에 꾸민 트리가 그대로 남아 있어요. 저장만 하면 내 트리 링크가 생겨서 친구들이 편지를 달아 줄 수 있어요.${w ? ` ${w.n}님의 답장도 받을 수 있어요!` : ""}`,
              main: { label: "🎄 이어서 저장하기", run: () => { track.act("guestback"); closeScene(); router.push("/edit"); } }, later: { label: "나중에 할래요", run: closeScene } }, 0, "guestbackshow");
          else if (w && !/^\/(login|signup|welcome|forgot)/.test(location.pathname)) show({ text: `${w.n}님의 답장, 아직 받을 수 있어요! 내 트리만 만들면 돼요`, action: askAction(w), guide: true }); // 편지만 쓰고 나갔다가 다시 온 손님
          else if (t && !t.isOwner && matchMedia("(max-width: 600px)").matches) say(`${t.ownerNickname}님의 트리에 왔어요!`, 4); // 편지 달기 버튼은 화면에 크게 있어요
          else if (!st0.user && t && !t.isOwner) show({ text: `안녕! 여기는 ${t.ownerNickname}님의 트리예요 🎄 편지를 써서 장식으로 달아 주세요!`, action: { label: "💌 편지 쓰기", run: () => treeRef.current?.onWrite?.() }, guide: true });
          else if (!st0.user && location.pathname === "/") say("안녕! 저를 꾹 눌러 보세요!", 4); // 만들기 버튼은 화면에 크게 있어요
          else if (!st0.user && location.pathname === "/edit") say("마음껏 꾸며 보세요! 다 꾸미고 저장할 때 가입하면 돼요", 5);
          else if (!st0.user && !/^\/(login|signup|welcome|forgot)/.test(location.pathname)) show({ text: "안녕! 저는 말랑산타예요. 꾹 눌러 보세요! 내 트리를 만들면 저를 데려갈 수 있어요", action: { label: "🎄 내 트리 만들기", href: "/edit" } }, 9);
          else if (t && !t.isOwner) show({ text: `${t.ownerNickname}님의 트리에 왔어요! 🎄`, action: { label: "💌 편지 쓰기", run: () => treeRef.current?.onWrite?.() } }, 8);
          else if (guideOnce()) return;
          else if (st0.user && !st0.kakaoLinked && !/^\/(account|edit|forgot)/.test(location.pathname)) show({ text: "카카오를 연결해 두면 비밀번호를 잊어도 걱정 없어요!", action: { label: "💬 카카오 연결하기", href: "/account" }, guide: true });
          else say(contextLine(), 3);
        }, 1400);
        // 아직 만져 본 적 없으면 인사 대신 '만져 보세요'부터 말해요 (원래 안내는 그 뒤에 이어져요)
        if (!local.get("malangTouched", false) && !local.get("malangToday", null)) coaxing = setTimeout(() => {
          if (tourRef.current !== null || sceneRef.current || document.querySelector(".modal-bg") || /^\/(edit|login|signup|welcome|forgot|account|admin)/.test(location.pathname)) return;
          coaxNow();
        }, 1450);
      }
    } catch { /* 저장이 안 되면 인사는 건너뛰어요 */ }
    return () => { clearTimeout(hello); clearTimeout(coaxing); engine.destroy(); engineRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // '만져 보세요': 말하는 동안 1.5초마다 혼자 눌렸다 튀어 올라요 (6초 뒤나 화면을 옮기면 끝)
  useEffect(() => {
    if (!coax) return;
    const poke = () => engineRef.current?.poke();
    const first = setTimeout(poke, 450), t = setInterval(() => setTimeout(poke, 450), 1500), end = setTimeout(() => setCoax(false), 7000);
    return () => { clearTimeout(first); clearInterval(t); clearTimeout(end); };
  }, [coax]);
  // '잡아당겨 보세요'가 끝나면 (만져 봤거나 시간이 다 됐거나) 미뤄 둔 캐럴 안내를 띄워요
  useEffect(() => {
    if (coax || !carolPending.current) return;
    const t = setTimeout(() => { const f = carolPending.current; carolPending.current = null; if (f && !bubbleRef.current?.guide) f(); }, 2500);
    return () => clearTimeout(t);
  }, [coax]);

  // 친구·꾸미기·크기가 바뀌면 그림/크기만 바꿔요
  const artKey = `${st.friend}_${st.acc}`;
  useEffect(() => {
    const e = engineRef.current; if (!e || shownArt.current === artKey) return;
    shownArt.current = artKey;
    e.setArt(malangArt(st.friend, st.acc), MALANG_BOTTOM[st.friend], true).then(() => setHead(e.headHeight())).catch(() => {});
  }, [artKey, st.friend, st.acc]);
  useEffect(() => { const e = engineRef.current; if (!e) return; e.setSize(px); requestAnimationFrame(() => setHead(e.headHeight())); }, [px]);
  useEffect(() => { engineRef.current?.setPad(pad); }, [pad]);

  // 안내 한 칸: 그 칸을 비추고 말랑이가 통통 튀어요. 칸에서 뭔가 고르면 한 번 칭찬해 줘요
  useEffect(() => {
    if (tour === null) return;
    spot(TOUR[tour].sel);
    engineRef.current?.bounce(0.16);
    let praised = false;
    const onPick = (e: Event) => {
      const t = e.target as HTMLElement;
      if (praised || !t.closest?.(".malang-spot") || t.closest(".save-bar") || !t.closest("button, input")) return;
      praised = true; engineRef.current?.bounce(0.12); say(pick(["오, 잘 어울려요!", "완전 예쁘다~", "센스 최고!"]), 1.4);
    };
    document.addEventListener("click", onPick);
    return () => document.removeEventListener("click", onPick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour]);
  const endTour = () => { setTour(null); spot(""); local.set(tourKey(), true); };

  useEffect(() => {
    if (!open && !moving) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); setMoving(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, moving]);

  // 트리 화면에서 새 편지가 오면 출렁
  const prevLetters = useRef<number | null>(null);
  useEffect(() => {
    const c = tree?.letterCount ?? null;
    if (prevLetters.current !== null && c !== null && c > prevLetters.current) { engineRef.current?.bounce(0.16); say("편지 왔어요! 💌", 2.6); }
    prevLetters.current = c;
  }, [tree?.letterCount]);

  const choose = async (patch: { friend?: MalangFriend; acc?: MalangAcc }) => {
    malangSound.ui();
    setSt((s) => ({ ...s, ...patch }));
    const r = await fetch("/api/malang", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }).catch(() => null);
    setMsg(r?.ok ? "저장했어요 ✓" : "저장하지 못했어요");
    setTimeout(() => setMsg(""), 1800);
  };
  const changeSize = (s: Size) => { setSize(s); local.set("malangSize", s); malangSound.ui(); };

  // ── 자리 옮기기: 설정 버튼이나 (옮기기 중엔) 말랑이 몸을 잡고 끌어요 ──
  const dragProps = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      dragged.current = false;
      const b = dockRef.current!.getBoundingClientRect();
      drag.current = { x: e.clientX, y: e.clientY, r: vp.w - b.right + pad, b: vp.h - b.bottom, on: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current; if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.on && Math.hypot(dx, dy) < 8) return;
      if (!d.on) { d.on = true; dragged.current = true; setOpen(false); }
      setPos({ fx: clamp((d.r - dx - 6) / free.x, 0, 1), fy: clamp((d.b - dy - 42) / free.y, 0, 1) });
    },
    onPointerUp: () => {
      if (drag.current?.on) { if (pos) local.set("malangPos", pos); engineRef.current?.bounce(0.16); malangSound.ui(); }
      drag.current = null;
    },
    onPointerCancel: () => { if (drag.current?.on && pos) local.set("malangPos", pos); drag.current = null; },
  };
  const nudge = (e: React.KeyboardEvent) => {
    const d = ({ ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] } as Record<string, number[]>)[e.key];
    if (!d) return;
    e.preventDefault();
    const p = pos ?? { fx: 0, fy: 0 }, n = { fx: clamp(p.fx + d[0], 0, 1), fy: clamp(p.fy + d[1], 0, 1) };
    setPos(n); local.set("malangPos", n);
  };
  const resetPos = () => { setPos(null); local.set("malangPos", null); engineRef.current?.bounce(0.16); };

  if (onPlayground) return null;
  const sceneView = scene && <QuestScene scene={scene} friend={st.friend} acc={st.acc} />;
  const dockClass = `malang-dock ${onTree ? "on-tree" : pathname === "/edit" ? "on-edit" : pathname === "/" && atTop ? "on-home" : ""}`;
  if (hidden)
    return (
      <>
      <div className={`${dockClass} hidden`}>
        <button className="malang-gear" onClick={() => { setHidden(false); local.set("malangHidden", false); }} aria-label="말랑이 다시 보이기" title="말랑이 다시 보이기">🧸 말랑이 부르기</button>
      </div>
      {sceneView}
      </>
    );

  const tourText = tour !== null ? TOUR[tour].text : null;
  const text = moving ? "저를 잡고 원하는 곳으로 옮겨 주세요!" : line ?? tourText ?? bubble?.text ?? null;
  const plain = moving || !!tourText; // 지금은 보통 말풍선의 버튼·선물을 안 보여 줘요
  const dockW = Math.round(px * 2.3) + pad;
  // 말풍선 자리: 말랑이가 왼쪽 반에 있으면 왼쪽을 맞추고, 위가 좁으면 발밑으로 내려요 (화면 밖으로 안 나가게)
  const sayW = narrow ? 250 : 270;
  const bodyL = placed ? vp.w - placed.r - px : 0;
  const onLeft = !!placed && bodyL + px / 2 < vp.w / 2;
  const topRoom = placed ? vp.h - placed.b - head : Infinity;
  const below = !!placed && topRoom < 290 && placed.b > topRoom;
  let tail = Math.round(px * 0.5 - 4); // 말풍선 끝에서 말랑이 머리 가운데까지
  const sayStyle: React.CSSProperties & Record<`--${string}`, string> = below ? { top: Math.round(px * 2.1) + 42, bottom: "auto" } : { bottom: head + 10 };
  if (placed && onLeft) {
    const l = clamp(bodyL + 8, 8, Math.max(8, vp.w - sayW - 8));
    tail = Math.round(bodyL + px / 2 - l);
    sayStyle.left = dockW - pad - px + (l - bodyL); sayStyle.right = "auto";
  } else if (placed) {
    const rr = clamp(placed.r + 8, 8, Math.max(8, vp.w - sayW - 8));
    tail = Math.round(placed.r + px / 2 - rr);
    sayStyle.right = pad + (rr - placed.r);
  }
  sayStyle.minWidth = tail + 34; sayStyle["--tail"] = `${tail - 7}px`;
  // 설정창: 말랑이 옆, 화면 안쪽 (폰에선 CSS 가 아래쪽 넓은 창으로 바꿔요)
  const panelVars = {
    "--pr": `${placed ? Math.round(clamp(onLeft ? vp.w - bodyL - 332 : placed.r, 8, Math.max(8, vp.w - 340))) : 8}px`,
    "--pb": `${Math.round((placed?.b ?? (onTree ? 116 : 42)) + 8)}px`,
  } as React.CSSProperties;
  const name = malangName(st.friend);
  // 잠긴 친구·꾸미기를 누르면: 설정을 닫고 말랑이가 여는 방법을 알려 줘요
  const explainLock = (kind: MalangReward["kind"], id: string) => {
    const m = st.user ? missionFor(kind, id) : MALANG_MISSIONS[0];
    malangSound.ui(); setOpen(false);
    if (m) show({ text: st.user ? (m.id === "reply1" && !st.replies.length && !st.maybe.length ? "답장을 기다리는 친구가 생기면 편지함에서 답장해 주세요. 그럼 하트가 퐁퐁 나와요!" : m.hint) : "가입하면 저를 데려가고 다른 친구들도 만날 수 있어요!", action: actionFor(m), guide: true });
  };

  return (
    <>
    <div ref={dockRef} className={dockClass} style={{ width: dockW, height: Math.round(px * 2.1), ...(placed ? { right: placed.r - pad, bottom: placed.b } : {}) }}>
      <div ref={hostRef} className="malang-stage" aria-label={`${name} (꾹 누르거나 잡아당겨 보세요)`} />
      {moving && (
        <button className="malang-mover" {...dragProps} onKeyDown={nudge} style={{ right: pad, width: px + 8, height: head + 4 }}
          aria-label="말랑이 자리 옮기기 (끌거나 화살표 키)" />
      )}
      {text && (
        <div className={`santa-say ${moving ? "" : line ? "line" : !tourText && bubble?.guide ? "guide" : ""} ${onLeft ? "at-left" : ""} ${below ? "below" : ""}`} role="status" style={sayStyle}>
          <span>{text}</span>
          {moving && (
            <div className="say-row">
              <button className="btn small" onClick={() => { setMoving(false); say("여기 좋네요!"); }}>✓ 여기 둘래요</button>
              {pos && <button className="btn small ghost dark" onClick={resetPos}>원래 자리로</button>}
            </div>
          )}
          {!moving && !line && tourText && (
            <div className="say-row">
              <button className="btn small" onClick={() => { malangSound.ui(); if (tour! < TOUR.length - 1) setTour(tour! + 1); else endTour(); }}>
                {tour! < TOUR.length - 1 ? `다음 ▶ (${tour! + 1}/${TOUR.length})` : "알겠어요!"}
              </button>
              {tour! < TOUR.length - 1 && <button className="btn small ghost dark" onClick={endTour}>그만 볼래요</button>}
            </div>
          )}
          {!line && !plain && !!bubble?.gifts?.length && (
            <div className="say-gifts">
              {bubble.gifts.map((g) => (
                <span key={g.kind + g.id}>
                  <GiftIcon gift={g} />
                  {g.kind === "friend" ? rewardName(g) : rewardName(g).replace(/^\S+\s/, "")}
                </span>
              ))}
            </div>
          )}
          {!line && !plain && bubble?.then && <span className="say-then">{bubble.then}</span>}
          {!line && !plain && (bubble?.action || bubble?.more) && (
            <div className="say-row">
              {[bubble.action, bubble.more].map((a, i) => a && (a.href
                ? <Link key={a.label} className={`btn small ${i ? "ghost dark" : ""}`} href={a.href} onClick={() => setBubble(null)}>{a.label}</Link>
                : <button key={a.label} className={`btn small ${i ? "ghost dark" : ""}`} onClick={() => { setBubble(null); a.run?.(); }}>{a.label}</button>))}
            </div>
          )}
          {!line && !plain && bubble?.guide && <button className="say-x" onClick={() => setBubble(null)} aria-label="안내 닫기">✕</button>}
        </div>
      )}
      <button className="malang-gear" {...dragProps} style={{ right: pad }} aria-expanded={open} title="설정 (누른 채 끌면 말랑이 자리를 옮겨요)"
        onClick={() => { if (dragged.current) { dragged.current = false; return; } setMoving(false); setOpen((o) => !o); malangSound.ui(); track.act("setting"); }}>⚙️ 설정</button>

      {open && (<>
        <button className="mp-back" tabIndex={-1} onClick={() => setOpen(false)} aria-label="설정 닫기" />
        <div className="malang-panel" role="dialog" aria-label="설정" style={panelVars}>
          <div className="mp-head"><b>⚙️ 설정</b><button className="mp-x" onClick={() => setOpen(false)} aria-label="닫기">✕</button></div>
          {/* 머리(✕)와 맨 아래 버튼은 그대로 있고, 이 가운데만 스크롤돼요 */}
          <div className="mp-body">

          {!st.user && (
            <div className="mp-guest">
              <span>가입하면 저를 데려가고, 링크만 공유해도 친구 3명이 한꺼번에 놀러 와요!</span>
              <Link className="btn small" href="/signup">🎄 가입하기</Link>
            </div>
          )}

          <div className="mp-label">말랑이 친구 <span className="mp-sub">· {name}</span></div>
          <div className="mp-friends">
            {MALANG_FRIENDS.map((f) => {
              const unlocked = st.friends.includes(f.id), m = missionFor("friend", f.id);
              return (
                <button key={f.id} className={`mp-friend ${st.friend === f.id ? "on" : ""} ${unlocked ? "" : "locked"}`} aria-pressed={st.friend === f.id}
                  onClick={() => (st.user && unlocked ? choose({ friend: f.id }) : explainLock("friend", f.id))}
                  aria-label={unlocked ? f.name : `${f.name} (잠김: ${m?.title ?? ""})`}
                  title={unlocked ? f.name : `🔒 ${m?.title ?? ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={malangArt(f.id, "plain")} alt={f.name} />
                  {!unlocked && <span className="mp-lock" aria-hidden>🔒</span>}
                </button>
              );
            })}
          </div>
          <div className="mp-label">꾸미기</div>
          <div className="mp-chips">
            {MALANG_ACCS.map((a) => {
              const unlocked = st.accs.includes(a.id), m = missionFor("acc", a.id);
              return (
                <button key={a.id} className={`mp-chip ${st.acc === a.id ? "on" : ""} ${unlocked ? "" : "locked"}`} aria-pressed={st.acc === a.id}
                  onClick={() => (st.user && unlocked ? choose({ acc: a.id }) : explainLock("acc", a.id))} title={unlocked ? a.name : `🔒 ${m?.title ?? ""}`}>
                  {unlocked ? a.name : `🔒 ${a.name.replace(/^\S+\s/, "")}`}
                </button>
              );
            })}
            <button className={`mp-chip ${st.metrics.replied && hearts ? "on" : ""} ${st.metrics.replied ? "" : "locked"}`} aria-pressed={!!st.metrics.replied && hearts} title={st.metrics.replied ? "만질 때 하트 켜고 끄기" : "🔒 편지에 답장하기"}
              onClick={() => { if (st.metrics.replied) { malangSound.ui(); malangHearts.setOn(!hearts); setHearts(!hearts); if (!hearts) malangHearts.pop(); } else explainLock("fx", "hearts"); }}>
              {st.metrics.replied ? "💗 하트 퐁퐁" : "🔒 하트 퐁퐁"}
            </button>
          </div>
          {(msg || st.friends.length < MALANG_FRIENDS.length) && <div className="mp-note" role="status">{msg || "🔒 를 누르면 만나는 방법을 알려 줘요"}</div>}

          <div className="mp-label">소리</div>
          <div className="mp-set">
            <div className="mp-row">
              <span className="mp-row-k">버튼</span>
              <div className="mp-vol-row"><UiSoundToggle className="mp-chip icon" /><span className="mp-sub">누를 때 도각 소리</span></div>
            </div>
            <div className="mp-row">
              <span className="mp-row-k">말랑이</span>
              <div className="mp-vol-row">
                <button className={`mp-chip icon ${!muted ? "on" : ""}`} aria-pressed={!muted} aria-label={muted ? "말랑이 소리 켜기" : "말랑이 소리 끄기"} title={muted ? "말랑이 소리 꺼짐" : "말랑이 소리 켜짐"}
                  onClick={() => { malangSound.setMuted(!muted); setMuted(!muted); malangSound.ui(); }}>{muted ? "🔇" : "🔊"}</button>
                <MalangVolume kind="sfx" onWake={() => setMuted(false)} />
              </div>
            </div>
            <div className="mp-row">
              <span className="mp-row-k">캐럴</span>
              <div className="mp-vol-row">
                <button className={`mp-chip bgm-toggle ${bgm.on ? "on" : ""}`} aria-pressed={bgm.on} title={bgm.on ? `지금: ${bgm.title}` : "캐럴 꺼짐"}
                  onClick={() => { track.act(bgm.on ? "musicoff" : "music"); malangBgm.set(!bgm.on); }}>{bgm.on ? "⏸ 끄기" : "▶ 틀기"}</button>
                <MalangVolume kind="bgm" />
                <button className="mp-chip icon" onClick={() => malangBgm.next()} title={`다음 곡 (지금: ${bgm.title})`} aria-label="다음 곡" disabled={!bgm.on}>⏭</button>
              </div>
            </div>
          </div>

          <div className="mp-label">말랑이 크기와 자리</div>
          <div className="mp-set">
            <div className="mp-row">
              <span className="mp-row-k">크기</span>
              <div className="mp-seg" role="group" aria-label="말랑이 크기">
                {(["small", "normal", "big"] as Size[]).map((s) => (
                  <button key={s} className={size === s ? "on" : ""} aria-pressed={size === s} onClick={() => changeSize(s)}>{s === "small" ? "작게" : s === "normal" ? "보통" : "크게"}</button>
                ))}
              </div>
            </div>
            <div className="mp-row">
              <span className="mp-row-k">자리</span>
              <div className="mp-chips">
                <button className="mp-chip" onClick={() => { setOpen(false); setMoving(true); malangSound.ui(); }}>📍 자리 옮기기</button>
                {pos && <button className="mp-chip" onClick={resetPos}>원래 자리로</button>}
              </div>
            </div>
            <div className="mp-row">
              <span className="mp-row-k">보이기</span>
              <div className="mp-chips">
                <button className="mp-chip" onClick={() => { setHidden(true); setOpen(false); local.set("malangHidden", true); }}>🙈 숨기기</button>
              </div>
            </div>
            <div className="mp-note">소리·크기·자리는 이 기기에만 저장돼요. ⚙️ 설정 버튼을 잡고 끌어도 옮겨져요</div>
          </div>
          <div className="mp-label">계정</div>
          <div className="mp-chips">
            {st.user
              ? <Link className="mp-chip" href="/account">🔑 카카오 · 비밀번호</Link>
              : <><Link className="mp-chip" href="/login">로그인</Link><Link className="mp-chip" href="/forgot">비밀번호 찾기</Link></>}
          </div>

          </div>
          <Link className="btn mp-play" href="/malang" onClick={() => setOpen(false)}>🎮 말랑 놀이터에서 크게 만지기</Link>
        </div>
      </>)}
    </div>
    {sceneView}
    </>
  );
}
