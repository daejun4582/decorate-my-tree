"use client";
// 말랑 비서 — 모든 화면 오른쪽 아래에서 따라다녀요 (app/layout.tsx 에 한 번만 들어가서 화면을 옮겨도 이어져요)
// - 처음 온 사람: 말랑산타를 만져 볼 수 있고, 가입하면 데려갈 수 있어요
// - 트리 만들기 → 링크 보내기 → 편지 쓰기를 하나 할 때마다 받은 선물과 '다음 할 일'을 말풍선으로 알려 줘요 (lib/malang.ts MALANG_MISSIONS)
// - 발밑 ⚙️ 설정 = 친구·꾸미기 / 소리·크기·숨기기 / 계정
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createMalangEngine, type MalangEngine } from "@/lib/malangEngine";
import { malangSound } from "@/lib/malangSound";
import { addSquish } from "@/lib/malangSquish";
import { malangBgm } from "@/lib/malangBgm";
import MalangVolume from "@/components/MalangVolume";
import { useMalangTree, type MalangDid } from "@/lib/malangBus";
import { openDate } from "@/lib/types";
import {
  BASE_ACCS, BASE_FRIENDS, DEFAULT_ACC, EMPTY_METRICS, MALANG_ACCS, MALANG_BOTTOM, MALANG_FRIENDS, MALANG_MISSIONS, malangArt, malangName, missionDone, missionFor, nextMission, rewardName,
  type MalangAcc, type MalangFriend, type MalangMetrics, type MalangMission, type MalangReward,
} from "@/lib/malang";

type Size = "small" | "normal" | "big";
const SIZE_SCALE: Record<Size, number> = { small: 0.75, normal: 1, big: 1.35 };
type State = { user: string | null; friend: MalangFriend; acc: MalangAcc; metrics: MalangMetrics; friends: MalangFriend[]; accs: MalangAcc[]; kakaoLinked: boolean };
type Action = { label: string; run?: () => void; href?: string };
/** guide = 다음 할 일·선물 말풍선: 저절로 안 사라지고 ✕ 로 닫아요 */
type Bubble = { text: string; action?: Action; more?: Action; gifts?: MalangReward[]; then?: string; guide?: boolean };
const GUEST: State = { user: null, friend: "mochi", acc: DEFAULT_ACC, metrics: EMPTY_METRICS, friends: BASE_FRIENDS, accs: BASE_ACCS, kakaoLinked: true };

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
  { sel: "", text: "트리 꾸미기 시작! 제가 하나씩 알려 줄게요 🎄" },
  { sel: "🌲 트리 고르기", text: "먼저 트리를 골라요. 파스텔 클레이 트리가 제일 말랑해요!" },
  { sel: "🎨 트리 모양", text: "색 조합이랑 키·너비를 바꿔 봐요. 미리보기에 바로 보여요" },
  { sel: "🌙 배경", text: "트리가 놓일 곳도 골라요. 눈 오는 밤 강력 추천!" },
  { sel: "✨ 효과", text: "전구랑 눈 내리기를 켜면 반짝반짝해져요" },
  { sel: "🎁 방 꾸미기", text: "트리 밑에 선물이랑 소품을 놓아요. 나무에 다는 장식은 친구들이 편지로 달아 줘요!" },
  { sel: ".save-bar", text: "다 꾸몄으면 저장! 그다음 링크를 친구들에게 보내면 편지가 와요 💌" },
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
  const [tour, setTour] = useState<number | null>(null);
  const [bgm, setBgm] = useState({ on: false, title: "" });
  const tourRef = useRef(tour); tourRef.current = tour;
  const timers = useRef<{ b?: ReturnType<typeof setTimeout>; l?: ReturnType<typeof setTimeout> }>({});
  const onPlayground = pathname.startsWith("/malang");
  const onTree = pathname.startsWith("/tree/");

  const px = Math.round((narrow ? 104 : 150) * SIZE_SCALE[size]);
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
    if (!s.user || m.id === "signup") return { label: "🎄 가입하기", href: "/signup" };
    // 트리가 있어야 링크도 보낼 수 있어요
    if (m.id === "tree" || ((m.id === "share" || m.id === "receive1") && !s.metrics.tree)) return { label: "🎨 트리 꾸미기", href: "/edit" };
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
    if (!s.user || !m || tourRef.current !== null) return false;
    if (/^\/(edit|login|signup|welcome|forgot|account|admin)/.test(location.pathname)) return false;
    if (t && !t.isOwner && m.id !== "write1") return false; // 남의 트리에선 편지부터 쓰게 둬요
    try {
      const k = `malangGuide:${m.id}`;
      if (sessionStorage.getItem(k)) return false;
      sessionStorage.setItem(k, "1");
    } catch { return false; }
    return showGuide(m);
  };

  // 지금 화면에 맞는 말 한마디
  const contextLine = () => {
    const s = stRef.current, t = treeRef.current;
    const pool: string[] = [...ddayLines(dday), ...timeLines()];
    if (!s.user) pool.push("가입하면 저를 데려갈 수 있어요!", "저 말고도 친구가 5명 더 있어요. 궁금하죠?");
    if (t?.isOwner) pool.push(t.letterCount ? `벌써 편지가 ${t.letterCount}통! 인기쟁이네요` : "링크를 보내면 친구들이 편지를 달아 줘요");
    if (t && !t.isOwner) pool.push(`${t.ownerNickname}에게 편지 한 통 어때요?`, "장식에 마우스를 올리면 누가 썼는지 보여요");
    if (pathname === "/edit") pool.push("트리 진짜 예쁘다~", "트리 밑에 선물 상자 놓아 봐요!");
    if (pathname === "/friends") pool.push("친구 트리에 편지 써 주면 엄청 좋아할 거예요");
    return pick(pool);
  };

  // ── 내 말랑 정보 불러오기 + 새로 열린 것 알려 주기 ──
  // did = 방금 한 일 (편지 쓰기·링크 보내기). 선물이 없어도 다음 할 일은 꼭 알려 줘요
  const load = async (did?: MalangDid) => {
    const d = await fetch("/api/malang", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (!d) return;
    if (!d.user) {
      setSt(GUEST); stRef.current = GUEST;
      if (did?.kind === "wrote") {
        engineRef.current?.bounce(0.18);
        show({ text: `편지를 달았어요! ${did.to}님이 크리스마스에 열어 볼 거예요 💌 이제 내 트리도 만들고 편지 받아 볼까요?`, action: { label: "🎄 내 트리 만들기", href: "/signup" }, guide: true });
      }
      return;
    }
    const next: State = { user: d.user, friend: d.friend, acc: d.acc, metrics: d.metrics, friends: d.unlockedFriends, accs: d.unlockedAccs, kakaoLinked: d.kakaoLinked !== false };
    stRef.current = next;
    // 창(편지·공유)이 열려 있으면 나중에 알려 줘요
    if (!did && document.querySelector(".modal-bg")) { setSt(next); return; }
    const seenKey = `malangSeen:${d.user}`;
    const seen = local.get<string[] | null>(seenKey, null);
    const doneIds = MALANG_MISSIONS.filter((m) => missionDone(m, next.metrics)).map((m) => "m:" + m.id);
    const now = [...next.friends.map((f) => "f:" + f), ...next.accs.map((a) => "a:" + a), ...doneIds];
    const nm = nextMission(next.metrics);
    let told = false;
    if (seen) {
      // 새로 열린 것들을 한 번에 알려 줘요 (공유하면 친구 3명이 우르르!) → 이어서 다음 할 일 버튼
      const fs = next.friends.filter((f) => !seen.includes("f:" + f)), as = next.accs.filter((a) => !seen.includes("a:" + a));
      const knowsMissions = seen.some((k) => k.startsWith("m:")); // 예전 기록엔 미션이 없어요 → 이미 한 미션으로 축하하지 않게
      const firstLetter = knowsMissions && doneIds.includes("m:receive1") && !seen.includes("m:receive1");
      if (fs.length || as.length) {
        const names = fs.map(malangName);
        const who = names.length > 1 ? `${names.length}명이 한꺼번에 놀러 왔어요!` : names.length ? "새 친구가 놀러 왔어요!" : "새 꾸미기가 열렸어요!";
        const lead = did?.kind === "wrote" ? "편지를 달았어요!" : did?.kind === "shared" ? "링크를 보냈어요!" : "선물이에요!";
        engineRef.current?.bounce(0.18);
        show({
          text: `🎉 ${lead} ${who}`, guide: true,
          gifts: [...fs.map((id) => ({ kind: "friend" as const, id })), ...as.map((id) => ({ kind: "acc" as const, id }))],
          then: nm?.hint, action: nm ? actionFor(nm) : undefined,
          more: { label: "바꿔 보기", run: () => setOpen(true) },
        });
        told = true;
      } else if (firstLetter && !did) {
        engineRef.current?.bounce(0.18);
        show({ text: "🎉 첫 편지가 왔어요! 크리스마스에 열어 봐요 💌", action: nm ? actionFor(nm) : undefined, guide: true });
        told = true;
      }
    }
    if (did && !told) {
      engineRef.current?.bounce(0.14);
      if (did.kind === "wrote") show({ text: `편지를 달았어요! ${did.to}님이 크리스마스에 열어 볼 거예요 💌${nm ? ` ${nm.hint}` : ""}`, action: nm ? actionFor(nm) : { label: "💌 다른 친구에게도 쓰기", href: "/friends" }, guide: true });
      else show({ text: nm && nm.id !== "receive1" ? `링크를 보냈어요! ${nm.hint}` : "링크를 보냈어요! 편지가 오면 제가 알려 줄게요 💌", action: nm && nm.id !== "receive1" ? actionFor(nm) : undefined, guide: true });
      told = true;
    }
    local.set(seenKey, now);
    setSt(next);
  };

  // 처음: 내 기기 설정, 친구 링크(?ref=) 기억, 내 말랑 불러오기
  useEffect(() => {
    setMuted(malangSound.muted);
    setSize(local.get<Size>("malangSize", "normal"));
    setHidden(local.get("malangHidden", false));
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
    const resume = () => { if (malangBgm.wanted && !malangBgm.on) malangBgm.set(true); window.removeEventListener("pointerdown", resume); };
    window.addEventListener("pointerdown", resume);
    return () => {
      unBgm(); window.removeEventListener("pointerdown", resume);
      mq.removeEventListener("change", onMq);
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
    const loaded = load();
    setOpen(false);
    setBubble((b) => (b?.guide ? null : b)); // 앞 화면에서 하던 안내는 접어요
    if (tourRef.current !== null && pathname !== "/edit") { setTour(null); spot(""); }
    if (pathname === "/edit" && !local.get("malangTourDone", false))
      setTimeout(() => { if (location.pathname === "/edit" && document.querySelector("h3")) setTour(0); }, 1500); // 로그인 화면으로 넘어갔으면 시작 안 해요
    // 접속하고 첫 화면은 아래 '첫 인사'가 맡아요 (새로고침이면 인사를 이미 했으니 안내를 이어 가요)
    let greeted = false;
    try { greeted = !!sessionStorage.getItem("malangHello"); } catch { /* 괜찮아요 */ }
    if (firstPage.current) { firstPage.current = false; if (!greeted) return; }
    // 다음 할 일이 있으면 그것부터, 없으면 가끔 한마디
    const here = pathname, r = Math.random();
    void loaded.then(() => setTimeout(() => {
      if (location.pathname !== here || bubbleRef.current?.guide || tourRef.current !== null || document.querySelector(".modal-bg")) return;
      if (guideOnce()) return;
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
      onStretch: () => say(pick(STRETCH)),
      onRelease: (moved) => {
        addSquish(!!stRef.current.user);
        const n = (local.get("malangToday", { d: "", n: 0 }) as { d: string; n: number });
        const today = new Date().toDateString(), cnt = n.d === today ? n.n + 1 : 1;
        local.set("malangToday", { d: today, n: cnt });
        if (cnt === 10 || cnt === 50 || cnt === 100) { say(`오늘 ${cnt}번째 말랑이에요! 🎉`, 2.6); return; }
        if (tourRef.current !== null) return;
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
    let hello: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!sessionStorage.getItem("malangHello")) {
        sessionStorage.setItem("malangHello", "1");
        hello = setTimeout(() => {
          const st0 = stRef.current, t = treeRef.current;
          if (bubbleRef.current?.guide || tourRef.current !== null || document.querySelector(".modal-bg")) return;
          if (!st0.user && t && !t.isOwner) show({ text: `안녕! 여기는 ${t.ownerNickname}님의 트리예요 🎄 편지를 써서 장식으로 달아 주세요!`, action: { label: "💌 편지 쓰기", run: () => treeRef.current?.onWrite?.() }, guide: true });
          else if (!st0.user && !/^\/(login|signup|welcome|forgot)/.test(location.pathname)) show({ text: "안녕! 저는 말랑산타예요. 꾹 눌러 보세요! 가입하면 저를 데려갈 수 있어요", action: { label: "🎄 가입하기", href: "/signup" } }, 9);
          else if (t && !t.isOwner) show({ text: `${t.ownerNickname}님의 트리에 왔어요! 🎄`, action: { label: "💌 편지 쓰기", run: () => treeRef.current?.onWrite?.() } }, 8);
          else if (guideOnce()) return;
          else if (st0.user && !st0.kakaoLinked && !/^\/(account|edit|forgot)/.test(location.pathname)) show({ text: "카카오를 연결해 두면 비밀번호를 잊어도 걱정 없어요!", action: { label: "💬 카카오 연결하기", href: "/account" }, guide: true });
          else say(contextLine(), 3);
        }, 1400);
      }
    } catch { /* 저장이 안 되면 인사는 건너뛰어요 */ }
    return () => { if (hello) clearTimeout(hello); engine.destroy(); engineRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // 친구·꾸미기·크기가 바뀌면 그림/크기만 바꿔요
  const artKey = `${st.friend}_${st.acc}`;
  useEffect(() => {
    const e = engineRef.current; if (!e || shownArt.current === artKey) return;
    shownArt.current = artKey;
    e.setArt(malangArt(st.friend, st.acc), MALANG_BOTTOM[st.friend], true).then(() => setHead(e.headHeight())).catch(() => {});
  }, [artKey, st.friend, st.acc]);
  useEffect(() => { const e = engineRef.current; if (!e) return; e.setSize(px); requestAnimationFrame(() => setHead(e.headHeight())); }, [px]);

  useEffect(() => { if (tour !== null) spot(TOUR[tour].sel); }, [tour]);
  const endTour = () => { setTour(null); spot(""); local.set("malangTourDone", true); };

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

  if (onPlayground) return null;
  const dockClass = `malang-dock ${onTree ? "on-tree" : ""}`;
  if (hidden)
    return (
      <div className={`${dockClass} hidden`}>
        <button className="malang-gear" onClick={() => { setHidden(false); local.set("malangHidden", false); }} aria-label="말랑이 다시 보이기" title="말랑이 다시 보이기">🧸 말랑이 부르기</button>
      </div>
    );

  const tourText = tour !== null ? TOUR[tour].text : null;
  const text = line ?? tourText ?? bubble?.text ?? null;
  const tail = Math.round(px * 0.5 - 4); // 말풍선 오른쪽 끝에서 말랑이 머리 가운데까지
  const name = malangName(st.friend);
  // 잠긴 친구·꾸미기를 누르면: 설정을 닫고 말랑이가 여는 방법을 알려 줘요
  const explainLock = (kind: "friend" | "acc", id: string) => {
    const m = st.user ? missionFor(kind, id) : MALANG_MISSIONS[0];
    malangSound.ui(); setOpen(false);
    if (m) show({ text: st.user ? m.hint : "가입하면 저를 데려가고 다른 친구들도 만날 수 있어요!", action: actionFor(m), guide: true });
  };

  return (
    <div className={dockClass} style={{ width: Math.round(px * 2.3), height: Math.round(px * 2.1) }}>
      <div ref={hostRef} className="malang-stage" aria-label={`${name} (꾹 누르거나 잡아당겨 보세요)`} />
      {text && (
        <div className={`santa-say ${line ? "line" : !tourText && bubble?.guide ? "guide" : ""}`} role="status"
          style={{ bottom: head + 10, minWidth: tail + 34, ["--tail" as string]: `${tail - 7}px` }}>
          <span>{text}</span>
          {!line && tourText && (
            <div className="say-row">
              <button className="btn small" onClick={() => { malangSound.ui(); if (tour! < TOUR.length - 1) setTour(tour! + 1); else endTour(); }}>
                {tour! < TOUR.length - 1 ? `다음 ▶ (${tour! + 1}/${TOUR.length})` : "알겠어요!"}
              </button>
              {tour! < TOUR.length - 1 && <button className="btn small ghost dark" onClick={endTour}>그만 볼래요</button>}
            </div>
          )}
          {!line && !tourText && !!bubble?.gifts?.length && (
            <div className="say-gifts">
              {bubble.gifts.map((g) => (
                <span key={g.kind + g.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.kind === "friend" ? malangArt(g.id, "plain") : malangArt("mochi", g.id)} alt="" />
                  {g.kind === "friend" ? rewardName(g) : rewardName(g).replace(/^\S+\s/, "")}
                </span>
              ))}
            </div>
          )}
          {!line && !tourText && bubble?.then && <span className="say-then">{bubble.then}</span>}
          {!line && !tourText && (bubble?.action || bubble?.more) && (
            <div className="say-row">
              {[bubble.action, bubble.more].map((a, i) => a && (a.href
                ? <Link key={a.label} className={`btn small ${i ? "ghost dark" : ""}`} href={a.href} onClick={() => setBubble(null)}>{a.label}</Link>
                : <button key={a.label} className={`btn small ${i ? "ghost dark" : ""}`} onClick={() => { setBubble(null); a.run?.(); }}>{a.label}</button>))}
            </div>
          )}
          {!line && !tourText && bubble?.guide && <button className="say-x" onClick={() => setBubble(null)} aria-label="안내 닫기">✕</button>}
        </div>
      )}
      <button className="malang-gear" onClick={() => { setOpen((o) => !o); malangSound.ui(); }} aria-expanded={open} title="설정 (말랑이·소리·크기)">⚙️ 설정</button>

      {open && (
        <div className="malang-panel" role="dialog" aria-label="설정">
          <div className="mp-head"><b>⚙️ 설정</b><button className="mp-x" onClick={() => setOpen(false)} aria-label="닫기">✕</button></div>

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
          </div>
          {(msg || st.friends.length < MALANG_FRIENDS.length) && <div className="mp-note" role="status">{msg || "🔒 를 누르면 만나는 방법을 알려 줘요"}</div>}

          <div className="mp-label">소리와 크기 <span className="mp-sub">· 이 기기에만 저장돼요</span></div>
          <div className="mp-set">
            <div className="mp-row">
              <span className="mp-row-k">효과음</span>
              <div className="mp-vol-row">
                <button className={`mp-chip icon ${!muted ? "on" : ""}`} aria-pressed={!muted} aria-label={muted ? "효과음 켜기" : "효과음 끄기"} title={muted ? "효과음 꺼짐" : "효과음 켜짐"}
                  onClick={() => { malangSound.setMuted(!muted); setMuted(!muted); if (muted) malangSound.ui(); }}>{muted ? "🔇" : "🔊"}</button>
                <MalangVolume kind="sfx" />
              </div>
            </div>
            <div className="mp-row">
              <span className="mp-row-k">캐럴</span>
              <div className="mp-vol-row">
                <button className={`mp-chip icon ${bgm.on ? "on" : ""}`} aria-pressed={bgm.on} aria-label={bgm.on ? "캐럴 끄기" : "캐럴 틀기"} title={bgm.on ? `캐럴 켜짐 · ${bgm.title}` : "캐럴 꺼짐"}
                  onClick={() => malangBgm.set(!bgm.on)}>{bgm.on ? "🎵" : "🔈"}</button>
                <MalangVolume kind="bgm" />
                <button className="mp-chip icon" onClick={() => malangBgm.next()} title={`다음 곡 (지금: ${bgm.title})`} aria-label="다음 곡" disabled={!bgm.on}>⏭</button>
              </div>
            </div>
            <div className="mp-row">
              <span className="mp-row-k">크기</span>
              <div className="mp-seg" role="group" aria-label="말랑이 크기">
                {(["small", "normal", "big"] as Size[]).map((s) => (
                  <button key={s} className={size === s ? "on" : ""} aria-pressed={size === s} onClick={() => changeSize(s)}>{s === "small" ? "작게" : s === "normal" ? "보통" : "크게"}</button>
                ))}
              </div>
            </div>
            <div className="mp-row">
              <span className="mp-row-k">보이기</span>
              <div className="mp-chips">
                <button className="mp-chip" onClick={() => { setHidden(true); setOpen(false); local.set("malangHidden", true); }}>🙈 말랑이 숨기기</button>
              </div>
            </div>
          </div>
          <div className="mp-label">계정</div>
          <div className="mp-chips">
            {st.user
              ? <Link className="mp-chip" href="/account">🔑 카카오 · 비밀번호</Link>
              : <><Link className="mp-chip" href="/login">로그인</Link><Link className="mp-chip" href="/forgot">비밀번호 찾기</Link></>}
          </div>

          <Link className="btn mp-play" href="/malang" onClick={() => setOpen(false)}>🎮 말랑 놀이터에서 크게 만지기</Link>
        </div>
      )}
    </div>
  );
}
