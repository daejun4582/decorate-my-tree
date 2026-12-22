// 캐럴 배경음악 — Kevin MacLeod 캐럴(incompetech.com, CC BY 3.0 · 출처 표기)을 잔잔한 곡과 신나는 곡을 번갈아 틀어요
// 출처: public/malang/CREDITS.txt · 기본은 아주 작은 소리로 켜져 있어요 (브라우저가 막아서 처음 화면을 만질 때 시작). 끄면 이 기기에서 계속 꺼져요
// 소리 크기는 Web Audio 볼륨으로 조절해요 — 아이폰은 audio.volume 을 무시해서 그냥 두면 최대 소리로 나와요
// 새 곡을 넣으려면: public/malang/bgm/ 에 mp3 를 넣고 여기에 한 줄 + CREDITS.txt 에 출처 한 줄
const TRACKS = [
  { src: "/malang/bgm/jingle-bells.mp3", title: "🎉 Jingle Bells" },
  { src: "/malang/bgm/jingle-calm.mp3", title: "🌙 Jingle Bells (잔잔하게)" },
  { src: "/malang/bgm/we-wish.mp3", title: "🎉 We Wish You a Merry Christmas" },
  { src: "/malang/bgm/silent-night.mp3", title: "🌙 Silent Night" },
  { src: "/malang/bgm/deck-halls.mp3", title: "🎉 Deck the Halls" },
  { src: "/malang/bgm/holy-night.mp3", title: "🌙 O Holy Night" },
  { src: "/malang/bgm/housetop.mp3", title: "🎉 Up on the Housetop" },
  { src: "/malang/bgm/angels-piano.mp3", title: "🌙 Angels We Have Heard on High (피아노)" },
  { src: "/malang/bgm/midnight-clear.mp3", title: "🌙 It Came Upon a Midnight Clear" },
  { src: "/malang/bgm/bethlehem.mp3", title: "🌙 O Little Town of Bethlehem" },
];
const KEY = "malangBgm";
const VOL_KEY = "malangBgmVol";
/** 캐럴 크기 0~1 (🧸 세부 설정·놀이터에서 조절, 이 기기에 저장) */
let volume = 0.1; // 처음 온 사람은 아주 작게
try { const v = parseFloat(localStorage.getItem(VOL_KEY) ?? ""); if (v >= 0 && v <= 1) volume = v; } catch { /* 저장이 안 되는 환경 */ }
let audio: HTMLAudioElement | null = null;
let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let idx = Math.floor(Math.random() * TRACKS.length);
let on = false;
const listeners = new Set<(on: boolean, title: string) => void>();
const emit = () => listeners.forEach((l) => l(on, TRACKS[idx].title));

function ensure() {
  if (audio || typeof window === "undefined") return audio;
  audio = new Audio();
  audio.volume = volume;
  audio.preload = "none";
  try {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (A) {
      ctx = new A();
      gain = ctx.createGain();
      gain.gain.value = volume;
      ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination);
      audio.volume = 1; // 크기는 gain 이 맡아요
    }
  } catch { ctx = null; gain = null; audio.volume = volume; }
  audio.addEventListener("ended", () => { idx = (idx + 1) % TRACKS.length; play(); });
  return audio;
}
function play() {
  const a = ensure(); if (!a) return;
  a.src = TRACKS[idx].src;
  if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
  a.play().catch(() => { on = false; emit(); }); // 브라우저가 막으면(만지기 전) 꺼진 걸로
  emit();
}

export const malangBgm = {
  /** 지난번에 켜 뒀는지 (켜기는 사용자가 한 번 누른 뒤에만 돼요) */
  get wanted() { try { return localStorage.getItem(KEY) !== "0"; } catch { return true; } }, // 직접 끈 적이 없으면 틀어요
  get on() { return on; },
  get title() { return TRACKS[idx].title; },
  get volume() { return volume; },
  setVolume(v: number) {
    volume = Math.max(0, Math.min(1, v));
    if (gain) gain.gain.value = volume; else if (audio) audio.volume = volume;
    try { localStorage.setItem(VOL_KEY, String(volume)); } catch { /* 무시 */ }
  },
  set(v: boolean) {
    on = v;
    try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* 괜찮아요 */ }
    if (v) play(); else { audio?.pause(); emit(); }
  },
  /** 저절로 시작 (켜 둔 기록을 남기지 않아요 — 직접 끄면 그때 "0") */
  start() { if (on) return; on = true; play(); },
  next() { idx = (idx + 1) % TRACKS.length; if (on) play(); else emit(); },
  subscribe(l: (on: boolean, title: string) => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};
