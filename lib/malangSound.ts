// 말랑 소리: 직접 골라 둔 ASMR 녹음(Freesound CC0)과 버튼 소리(Kenney CC0)를 음높이를 조금씩 바꿔 가며 틀어요
// 출처는 public/malang/CREDITS.txt

const FILES = {
  toy: ["a_toy_833469_2", "a_toy_833469_3", "a_toy_853531_1"], // 꾹 누르기: 말랑이 쥐는 소리
  slime: ["a_slime_587848_1", "a_slime_587848_2", "a_slime_666969_1", "a_slime_666969_3", "a_slime_794270_2", "a_slime_794270_3"], // 늘리기
  wrap: ["a_wrap_214675_1", "a_wrap_214675_2", "a_wrap_214675_3", "a_wrap_344698_1", "a_wrap_813195_1"], // 놓기: 뽁뽁이
  key: ["a_key_245716_1", "a_key_348238_1", "a_key_412926_2", "a_key_537978_1", "a_key_537978_2", "a_key_537978_3"], // 버튼
} as const;
type Group = keyof typeof FILES;

// 소리는 두 가지로 나뉘어요 (모두 이 기기에 저장)
// - 말랑이 소리(쥐기·늘리기·놓기): 처음엔 꺼져 있고, 켜고 끄기와 크기를 정할 수 있어요
// - 버튼 소리(도각): 처음부터 작게 나고, 켜고 끌 수만 있어요
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 저장이 안 되는 환경 */ } };
const ON_KEY = "malangSquishOn", UI_KEY = "malangUiOn", VOL_KEY = "malangSfxVol";
const OLD_MUTE = read("malangMute"); // 둘로 나누기 전의 설정: 직접 켜거나 껐던 사람은 그대로 이어 가요
const UI_GAIN = 0.35;
/** 말랑이 소리 크기 0~1 */
let volume = 0.3;
const savedVol = parseFloat(read(VOL_KEY) ?? "");
if (savedVol >= 0 && savedVol <= 1) volume = savedVol;
let muted = (read(ON_KEY) ?? (OLD_MUTE === "0" || (OLD_MUTE === null && read(VOL_KEY) !== null) ? "1" : "0")) !== "1";
let uiOn = (read(UI_KEY) ?? (OLD_MUTE === "1" ? "0" : "1")) === "1";
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const bufs = new Map<string, AudioBuffer>();
const loading = new Set<Group>();
let lastSquish = 0;

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** 첫 터치 때 소리를 켜고 그 종류의 파일만 불러와요 (브라우저는 사용자가 만지기 전엔 소리를 막아요) */
function unlock(group: Group): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 10;
    master = ctx.createGain(); master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  if (!loading.has(group)) {
    loading.add(group);
    for (const name of FILES[group]) {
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
  if (!unlock(group) || !ctx || !master) return;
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
    write(VOL_KEY, String(volume));
  },
  setMuted(v: boolean) {
    muted = v;
    write(ON_KEY, v ? "0" : "1");
    if (!v) { unlock("toy"); unlock("slime"); unlock("wrap"); } // 켜는 순간 미리 불러와서 첫 만지기부터 소리가 나게
  },
  get uiOn() { return uiOn; },
  setUi(v: boolean) { uiOn = v; write(UI_KEY, v ? "1" : "0"); },
  press() { if (!muted) play("toy", 0.85 + Math.random() * 0.3, 0.9 * volume); },
  release(pulled = 0) { if (!muted) play("wrap", 0.95 + Math.random() * 0.2 - pulled * 0.15, 0.85 * volume); },
  squish(level: number) {
    if (muted) return;
    const now = performance.now();
    if (now - lastSquish < 240) return;
    lastSquish = now;
    play("slime", 1.05 - level * 0.2, (0.22 + level * 0.18) * volume);
  },
  ui() { if (uiOn) play("key", 0.95 + Math.random() * 0.1, UI_GAIN); },
};
