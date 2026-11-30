// 말랑산타 — 만지면 말랑하게 반응하는 모찌 눈사람 (산타 모자)
// ─────────────────────────────────────────────────────────────
// 파일 없이 기본 도형으로 만들어요. 반응은 "스프링" 하나로:
//   s(키 비율)가 1에서 벗어나면 되돌아오려는 힘 + 마찰 →  말랑말랑 출렁임
//   부피는 그대로: 납작해지면 옆으로 퍼지고(1/√s), 늘어나면 홀쭉해져요
// 학생들이 고쳐보기 좋은 곳: SPRING(말랑함), LINES(대사), 색(COLORS)
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { clay } from "./pastelTree";

const COLORS = {
  snow: "#fbf8ff",
  hat: "#f0707e",
  trim: "#ffffff",
  cheek: "#ffb3c3",
  eye: "#3a3040",
  mitten: "#f0707e",
};
const SPRING = { k: 220, c: 9 }; // k 낮추면 더 쫀득, c 낮추면 더 오래 출렁
const LINES = ["메리 크리스마스!", "말랑말랑~", "호호호!", "편지 써 줘서 고마워!", "선물 받고 싶다~", "눈이 펑펑!", "간지러워 >_<"];

export type MalangSanta = {
  group: THREE.Group;
  /** 레이캐스트용 (보이지 않는 큰 공) */
  hitTarget: THREE.Object3D;
  update: (dt: number, t: number) => void;
  tap: () => void;
  dragStart: () => void;
  dragMove: (dyPixels: number) => void;
  dragEnd: (moved: boolean) => void;
  pressStart: () => void;
  pressEnd: () => void;
  hop: (line?: string) => void;
  /** 잡아당기기: 잡은 곳(캐릭터 안쪽 좌표) → 끌어당긴 만큼(같은 좌표계) → 놓기 */
  grab: (localPoint: THREE.Vector3) => void;
  pull: (localOffset: THREE.Vector3) => void;
  release: () => void;
  /** 잡기 레이캐스트 대상 (말랑한 몸통·머리) 과 그 좌표계 */
  grabTargets: THREE.Object3D[];
  space: THREE.Object3D;
  say: (text: string, sec?: number) => void;
  /** 머리 위 말풍선 자리 (월드 좌표) */
  bubbleAnchor: () => THREE.Vector3;
  /** 지금 보여줄 대사 (없으면 null) */
  line: () => string | null;
};

/** ♥ / ❄ 글자를 그린 작은 그림 */
function glyphTexture(ch: string, color: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.font = "48px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(ch, 32, 36);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createMalangSanta(reducedMotion = false): MalangSanta {
  const group = new THREE.Group(); // 기준점 = 발바닥
  const squish = new THREE.Group(); // 이 그룹만 찌그러져요
  group.add(squish);
  const amp = reducedMotion ? 0.35 : 1;

  // 광나는 말랑 재질: 매끈한 겉(클리어코트 1) + 살짝 부드러운 가장자리(sheen)
  const mat = (c: string, extra = {}) =>
    clay(c, { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.25, sheenRoughness: 0.4, ...extra });
  const snowMat = mat(COLORS.snow, { roughness: 0.32 });

  // 몸통 + 머리 (찹쌀떡처럼 살짝 납작)
  // 꼭짓점을 squish 좌표로 바로 만들어 둬요 (잡아당기기 변형이 같은 좌표에서 계산되게)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 48, 32).scale(1, 0.82, 1).translate(0, 0.41, 0), snowMat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 48, 32).scale(1, 0.92, 1).translate(0, 0.98, 0), snowMat);
  squish.add(body, head);
  const soft = [body, head].map((m) => ({ mesh: m, base: (m.geometry.attributes.position.array as Float32Array).slice() }));

  // 얼굴 (앞 = +z)
  const face = new THREE.Group();
  face.position.set(0, 0.98, 0);
  head.parent!.add(face);
  const eyeGeo = new THREE.SphereGeometry(0.045, 16, 12);
  const eyeMat = new THREE.MeshStandardMaterial({ color: COLORS.eye, roughness: 0.3 });
  const eyes = [-0.12, 0.12].map((x) => {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.position.set(x, 0.02, 0.335);
    e.scale.set(1, 1.25, 0.6);
    face.add(e);
    return e;
  });
  // ">  <" 눈 (탭하면 잠깐)
  const happy = new THREE.Group();
  for (const side of [-1, 1]) {
    for (const s of [1, -1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.02), eyeMat);
      bar.position.set(side * 0.12 + side * 0.012, 0.02 + s * 0.016, 0.348);
      bar.rotation.z = side * s * 0.6;
      happy.add(bar);
    }
  }
  happy.visible = false;
  face.add(happy);
  // 볼터치
  const cheekMat = new THREE.MeshBasicMaterial({ color: COLORS.cheek, transparent: true, opacity: 0.75 });
  const cheeks = [-0.21, 0.21].map((x) => {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.055, 20), cheekMat);
    c.position.set(x, -0.07, 0.305);
    c.rotation.y = x * 1.4;
    face.add(c);
    return c;
  });
  // 입 (작은 웃음)
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 16, Math.PI), eyeMat);
  mouth.position.set(0, -0.08, 0.352);
  mouth.rotation.z = Math.PI;
  face.add(mouth);

  // 산타 모자: 빨간 원뿔(살짝 꺾임) + 흰 털 테두리 + 방울
  const hat = new THREE.Group();
  hat.position.set(0, 1.2, -0.02);
  hat.rotation.z = -0.18;
  const hatMat = mat(COLORS.hat);
  const trimMat = clay(COLORS.trim, { sheen: 0.9, roughness: 0.8, clearcoat: 0 }); // 털은 보송하게 (광 없이)
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 32, 6), hatMat);
  cone.position.y = 0.24;
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.075, 16, 40), trimMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.02;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), trimMat);
  pom.position.set(0.06, 0.5, 0);
  hat.add(cone, trim, pom);
  squish.add(hat);

  // 작은 벙어리장갑 손
  const mittenMat = mat(COLORS.mitten);
  const mittens = [-1, 1].map((side) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), mittenMat);
    m.position.set(side * 0.47, 0.42, 0.08);
    m.scale.set(0.9, 1, 0.8);
    squish.add(m);
    return m;
  });
  // 얼굴·모자·손도 잡아당긴 쪽으로 같이 끌려가요
  const riders = [face, hat, ...mittens].map((o) => ({ o, base: o.position.clone() }));
  squish.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });

  // 레이캐스트용 큰 공 (보이지 않음) — 작은 화면에서도 탭하기 쉽게
  const hitTarget = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hitTarget.position.y = 0.7;
  hitTarget.userData.santa = true;
  group.add(hitTarget);

  // 파티클 (♥ ❄) — 미리 만들어 두고 재사용
  const heartTex = glyphTexture("♥", "#ff8fab");
  const snowTex = glyphTexture("❄", "#bfe3ff");
  const particles = Array.from({ length: 14 }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false, opacity: 0 }));
    sp.scale.setScalar(0.22);
    sp.visible = false;
    sp.userData = { life: 0, vel: new THREE.Vector3() };
    group.add(sp);
    return sp;
  });
  const burst = (n: number, snowy: boolean) => {
    if (reducedMotion) return;
    let made = 0;
    for (const p of particles) {
      if (made >= n) break;
      if (p.userData.life > 0) continue;
      (p.material as THREE.SpriteMaterial).map = snowy ? snowTex : heartTex;
      p.position.set((Math.random() - 0.5) * 0.4, 1.2 + Math.random() * 0.2, 0.2);
      p.userData.vel.set((Math.random() - 0.5) * 1.4, 1.2 + Math.random() * 0.9, (Math.random() - 0.2) * 0.6);
      p.userData.life = 1;
      p.visible = true;
      made++;
    }
  };

  // ── 상태 ──
  let s = 1, v = 0; // 키 비율 스프링
  let tilt = 0, tiltV = 0; // 좌우 기울기 스프링
  let jumpY = 0, jumpV = 0; // 점프
  let dragging = false, dragS = 1;
  let blinkAt = 2 + Math.random() * 3, blinkT = -1;
  let happyUntil = 0, lineUntil = 0, currentLine: string | null = null;
  let pressAt = -1, blush = 0;
  let taps: number[] = [];
  let now = 0;
  // 잡아당기기 상태
  const grabPoint = new THREE.Vector3();
  const pullOff = new THREE.Vector3(), pullVel = new THREE.Vector3(), pullTarget = new THREE.Vector3();
  let grabbing = false, pullActive = false;
  const SIGMA = 0.3; // 잡은 곳 주변 얼마나 넓게 늘어날지
  const falloff = (x: number, y: number, z: number) => {
    const d2 = (x - grabPoint.x) ** 2 + (y - grabPoint.y) ** 2 + (z - grabPoint.z) ** 2;
    return Math.exp(-d2 / (2 * SIGMA * SIGMA));
  };
  const applyPull = () => {
    for (const { mesh, base } of soft) {
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const w = falloff(base[i], base[i + 1], base[i + 2]);
        arr[i] = base[i] + pullOff.x * w;
        arr[i + 1] = base[i + 1] + pullOff.y * w;
        arr[i + 2] = base[i + 2] + pullOff.z * w;
      }
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    for (const r of riders) {
      const w = falloff(r.base.x, r.base.y, r.base.z) * 0.85;
      r.o.position.copy(r.base).addScaledVector(pullOff, w);
    }
  };

  const say = (text: string, sec = 1.8) => {
    currentLine = text;
    lineUntil = now + sec;
  };

  const api: MalangSanta = {
    group,
    hitTarget,
    grabTargets: [body, head],
    space: squish,
    say: (text, sec) => say(text, sec),
    grab(p) {
      grabPoint.copy(p);
      grabbing = true;
      pullActive = true;
      pullTarget.set(0, 0, 0);
      pullVel.set(0, 0, 0);
    },
    pull(off) {
      // 너무 멀리는 못 늘어나게 (말랑하지만 찢어지면 안 돼요)
      pullTarget.copy(off);
      if (pullTarget.length() > 0.55) pullTarget.setLength(0.55);
    },
    release() {
      if (!grabbing) return;
      grabbing = false;
      if (pullOff.length() > 0.12) {
        happyUntil = now + 0.6;
        say(["으아~ 늘어난다!", "말랑말랑~", "띠용!", "놓으면 돌아가요~"][Math.floor(Math.random() * 4)]);
        playBoing();
      }
    },
    tap() {
      v -= 5.5 * amp; // 꾹 눌렀다가 튕겨 올라와요
      tiltV += (Math.random() < 0.5 ? -1 : 1) * 3 * amp;
      happyUntil = now + 0.45;
      burst(4, false);
      taps = [...taps.filter((t) => now - t < 0.8), now];
      if (taps.length >= 3) {
        taps = [];
        api.hop("호호호! 눈 선물~");
        burst(10, true);
      } else if (Math.random() < 0.55) say(LINES[Math.floor(Math.random() * LINES.length)]);
      playBoing();
    },
    dragStart() {
      dragging = true;
      dragS = 1;
    },
    dragMove(dy) {
      // 위로 끌면 쭈욱 늘어나고, 아래로 누르면 납작
      dragS = THREE.MathUtils.clamp(1 - dy / 220, 0.68, 1.5);
    },
    dragEnd(moved) {
      dragging = false;
      if (!moved) return; // 그냥 탭이면 늘리기 반응 없이 끝 (tap 이 따로 불려요)
      v = (dragS - 1) * -2; // 놓으면 반동
      if (Math.abs(dragS - 1) > 0.15) {
        happyUntil = now + 0.5;
        say(dragS > 1 ? "으아~ 늘어난다!" : "꾸욱~");
        playBoing();
      }
    },
    pressStart() {
      pressAt = now;
    },
    pressEnd() {
      pressAt = -1;
    },
    hop(line) {
      if (jumpY <= 0.001) jumpV = 3.2 * (reducedMotion ? 0.5 : 1);
      if (line) say(line, 2.2);
    },
    bubbleAnchor: () => group.localToWorld(new THREE.Vector3(0, 1.85 * s + jumpY, 0)),
    line: () => (now < lineUntil ? currentLine : null),
    update(dt, t) {
      now = t;
      dt = Math.min(dt, 1 / 30);
      // 키 스프링 (드래그 중이면 손가락을 따라가요)
      if (dragging) {
        s += (dragS - s) * Math.min(1, dt * 18);
        v = 0;
      } else {
        const a = -SPRING.k * (s - 1) - SPRING.c * v;
        v += a * dt;
        s += v * dt;
      }
      const breathe = reducedMotion ? 0 : 0.018 * Math.sin(t * 2.2);
      const sy = THREE.MathUtils.clamp(s + breathe, 0.55, 1.6);
      const sxz = 1 / Math.sqrt(sy);
      squish.scale.set(sxz, sy, sxz);
      // 기울기 스프링
      tiltV += (-160 * tilt - 8 * tiltV) * dt;
      tilt += tiltV * dt;
      squish.rotation.z = tilt * 0.12;
      // 점프 (중력)
      if (jumpY > 0 || jumpV > 0) {
        jumpV -= 12 * dt;
        jumpY = Math.max(0, jumpY + jumpV * dt);
        if (jumpY === 0 && jumpV < 0) {
          jumpV = 0;
          v -= 3 * amp; // 착지하면 찌그러짐
        }
      }
      squish.position.y = jumpY;
      // 잡아당기기: 잡고 있으면 손가락을 따라가고, 놓으면 띠용~ 출렁이며 돌아와요
      if (pullActive) {
        if (grabbing) pullOff.lerp(pullTarget, Math.min(1, dt * 20));
        else {
          const ax = -170 * pullOff.x - 6.5 * pullVel.x, ay = -170 * pullOff.y - 6.5 * pullVel.y, az = -170 * pullOff.z - 6.5 * pullVel.z;
          pullVel.x += ax * dt; pullVel.y += ay * dt; pullVel.z += az * dt;
          pullOff.addScaledVector(pullVel, dt);
          if (pullOff.length() < 0.002 && pullVel.length() < 0.01) {
            pullOff.set(0, 0, 0);
            pullActive = false;
          }
        }
        applyPull();
      }
      // 모자 방울이 살랑
      hat.rotation.z = -0.18 + Math.sin(t * 3) * 0.04 * amp - tilt * 0.05;
      // 깜빡임
      if (t > blinkAt && blinkT < 0) blinkT = 0;
      if (blinkT >= 0) {
        blinkT += dt;
        const k = Math.min(1, blinkT / 0.12);
        const open = k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2;
        eyes.forEach((e) => (e.scale.y = 1.25 * Math.max(0.08, open)));
        if (k >= 1) {
          blinkT = -1;
          blinkAt = t + 2 + Math.random() * 3;
        }
      }
      const isHappy = t < happyUntil;
      happy.visible = isHappy;
      eyes.forEach((e) => (e.visible = !isHappy));
      // 오래 누르면 볼이 빨개져요
      const pressing = pressAt >= 0 && t - pressAt > 0.5;
      blush += ((pressing ? 1 : 0) - blush) * Math.min(1, dt * 4);
      cheekMat.color.set(COLORS.cheek).lerp(new THREE.Color("#ff5d7a"), blush);
      cheeks.forEach((c) => c.scale.setScalar(1 + blush * 0.4));
      if (pressing && Math.random() < dt * 2) burst(1, false);
      // 파티클
      for (const p of particles) {
        if (p.userData.life <= 0) continue;
        p.userData.life -= dt * 0.9;
        p.position.addScaledVector(p.userData.vel, dt);
        p.userData.vel.y -= 0.6 * dt;
        (p.material as THREE.SpriteMaterial).opacity = Math.max(0, p.userData.life);
        if (p.userData.life <= 0) p.visible = false;
      }
    },
  };
  return api;
}

// ── "뽀잉" 소리: 음원 파일 없이 Web Audio 로 만들어요 (첫 탭 이후에만 재생) ──
let audio: AudioContext | null = null;
export const santaSound = {
  muted: (() => {
    try {
      return localStorage.getItem("santaMute") === "1";
    } catch {
      return false;
    }
  })(),
  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem("santaMute", m ? "1" : "0");
    } catch {
      /* 저장 안 되면 그냥 이번만 */
    }
  },
};
function playBoing() {
  if (santaSound.muted || typeof window === "undefined") return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const t = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  } catch {
    /* 소리를 못 내는 환경이면 조용히 */
  }
}
