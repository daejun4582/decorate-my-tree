// 캐럴 배경음악 — 미 공군 군악대 캐럴·재즈(공개 도메인) + 오르골(CC BY 3.0, 출처 표기)을 돌아가며 틀어요
// 출처: public/malang/CREDITS.txt · 기본은 꺼져 있고 🧸 설정창에서 켜요 (켜 두면 화면을 옮겨도 계속)
// 새 곡을 넣으려면: public/malang/bgm/ 에 mp3 를 넣고 여기에 한 줄 + CREDITS.txt 에 출처 한 줄
const TRACKS = [
  { src: "/malang/bgm/jingle.mp3", title: "Jingle Bells" },
  { src: "/malang/bgm/musicbox.mp3", title: "🎶 오르골 캐럴 (Mark Robotham)" },
  { src: "/malang/bgm/wenceslas.mp3", title: "🎷 Good King Wenceslas (재즈)" },
  { src: "/malang/bgm/wewish.mp3", title: "We Wish You a Merry Christmas" },
  { src: "/malang/bgm/otree.mp3", title: "🎷 O Christmas Tree (재즈)" },
  { src: "/malang/bgm/joy.mp3", title: "Joy to the World" },
  { src: "/malang/bgm/manger.mp3", title: "🎷 Away in a Manger (재즈)" },
];
const KEY = "malangBgm";
let audio: HTMLAudioElement | null = null;
let idx = Math.floor(Math.random() * TRACKS.length);
let on = false;
const listeners = new Set<(on: boolean, title: string) => void>();
const emit = () => listeners.forEach((l) => l(on, TRACKS[idx].title));

function ensure() {
  if (audio || typeof window === "undefined") return audio;
  audio = new Audio();
  audio.volume = 0.32;
  audio.preload = "none";
  audio.addEventListener("ended", () => { idx = (idx + 1) % TRACKS.length; play(); });
  return audio;
}
function play() {
  const a = ensure(); if (!a) return;
  a.src = TRACKS[idx].src;
  a.play().catch(() => { on = false; emit(); }); // 브라우저가 막으면(만지기 전) 꺼진 걸로
  emit();
}

export const malangBgm = {
  /** 지난번에 켜 뒀는지 (켜기는 사용자가 한 번 누른 뒤에만 돼요) */
  get wanted() { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } },
  get on() { return on; },
  get title() { return TRACKS[idx].title; },
  set(v: boolean) {
    on = v;
    try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* 괜찮아요 */ }
    if (v) play(); else { audio?.pause(); emit(); }
  },
  next() { idx = (idx + 1) % TRACKS.length; if (on) play(); else emit(); },
  subscribe(l: (on: boolean, title: string) => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};
