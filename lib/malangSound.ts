// 말랑 소리: 직접 골라 둔 ASMR 녹음(Freesound CC0)과 버튼 소리(Kenney CC0)를 음높이를 조금씩 바꿔 가며 틀어요
// 출처는 public/malang/CREDITS.txt

const FILES = {
  toy: ["a_toy_833469_2", "a_toy_833469_3", "a_toy_853531_1"], // 꾹 누르기: 말랑이 쥐는 소리
  slime: ["a_slime_587848_1", "a_slime_587848_2", "a_slime_666969_1", "a_slime_666969_3", "a_slime_794270_2", "a_slime_794270_3"], // 늘리기
  wrap: ["a_wrap_214675_1", "a_wrap_214675_2", "a_wrap_214675_3", "a_wrap_344698_1", "a_wrap_813195_1"], // 놓기: 뽁뽁이
  key: ["a_key_245716_1", "a_key_348238_1", "a_key_412926_2", "a_key_537978_1", "a_key_537978_2", "a_key_537978_3"], // 버튼
} as const;
type Group = keyof typeof FILES;

const MUTE_KEY = "malangMute";
const VOL_KEY = "malangSfxVol";
/** 효과음 크기 0~1 (🧸 세부 설정·놀이터에서 조절, 이 기기에 저장) */
let volume = 0.8;
try { const v = parseFloat(localStorage.getItem(VOL_KEY) ?? ""); if (v >= 0 && v <= 1) volume = v; } catch { /* 저장이 안 되는 환경 */ }
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const bufs = new Map<string, AudioBuffer>();
let loading = false;
let lastSquish = 0;
let muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch { /* 저장이 안 되는 환경 */ }

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** 첫 터치 때 소리를 켜고 파일을 불러와요 (브라우저는 사용자가 만지기 전엔 소리를 막아요) */
function unlock(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 10;
    master = ctx.createGain(); master.gain.value = 0.9 * volume;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  if (!loading) {
    loading = true;
    for (const name of Object.values(FILES).flat()) {
      fetch(`/malang/sfx/${name}.mp3`)
        .then((r) => r.arrayBuffer())
        .then((a) => ctx!.decodeAudioData(a))
        .then((b) => { bufs.set(name, b); })
        .catch(() => { /* 이 소리 하나는 건너뛰어요 */ });
    }
  }
  return ctx;
}

function play(group: Group, rate: number, vol: number) {
  if (muted || !unlock() || !ctx || !master) return;
  const ready = FILES[group].filter((n) => bufs.has(n));
  if (!ready.length) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = bufs.get(pick(ready))!;
  s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g).connect(master); s.start();
}

export const malangSound = {
  get muted() { return muted; },
  get volume() { return volume; },
  setVolume(v: number) {
    volume = Math.max(0, Math.min(1, v));
    if (master) master.gain.value = 0.9 * volume;
    try { localStorage.setItem(VOL_KEY, String(volume)); } catch { /* 무시 */ }
  },
  setMuted(v: boolean) {
    muted = v;
    try { localStorage.setItem(MUTE_KEY, v ? "1" : "0"); } catch { /* 무시 */ }
  },
  unlock,
  press() { play("toy", 0.85 + Math.random() * 0.3, 0.9); },
  release(pulled = 0) { play("wrap", 0.95 + Math.random() * 0.2 - pulled * 0.15, 0.85); },
  squish(level: number) {
    const now = performance.now();
    if (now - lastSquish < 240) return;
    lastSquish = now;
    play("slime", 1.05 - level * 0.2, 0.22 + level * 0.18);
  },
  ui() { play("key", 0.95 + Math.random() * 0.1, 0.7); },
};
