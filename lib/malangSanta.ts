// 말랑산타 — 만지면 말랑하게 반응하는 모찌 눈사람 (산타 모자)
// ─────────────────────────────────────────────────────────────
// 파일 없이 기본 도형으로 만들어요.
//  · 키 스프링: s(키 비율)가 1에서 벗어나면 되돌아오려는 힘 + 마찰 → 말랑말랑 출렁임 (부피는 그대로)
//  · 잡아당기기: 잡은 곳 주변 꼭짓점이 끌려가고, 놓으면 스프링으로 띠용 복귀
//  · 디테일: 반짝이는 눈(하이라이트 2점·커서 따라보기·깜빡임), 표정 4종, 그라데이션 볼터치,
//            접지 그림자, 모자 끝·방울이 늦게 따라오는 2차 모션, 숨쉬기·두리번·하품·잠들기
// 학생들이 고쳐보기 좋은 곳: SPRING(말랑함), LINES(대사), COLORS(색)
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { clay } from "./pastelTree";

const COLORS = {
  snow: "#fdfaff",
  hat: "#ef6b7b",
  trim: "#ffffff",
  cheek: "255,138,160", // rgb (그라데이션용)
  eye: "#2f2636",
  mitten: "#ef6b7b",
};
const SPRING = { k: 220, c: 9 }; // k 낮추면 더 쫀득, c 낮추면 더 오래 출렁
const LINES = ["메리 크리스마스!", "말랑말랑~", "호호호!", "편지 써 줘서 고마워!", "선물 받고 싶다~", "눈이 펑펑!", "간지러워 >_<"];

export type Expression = "normal" | "happy" | "surprised" | "sleepy";

export type MalangSanta = {
  group: THREE.Group;
  hitTarget: THREE.Object3D;
  update: (dt: number, t: number) => void;
  tap: () => void;
  pressStart: () => void;
  pressEnd: () => void;
  hop: (line?: string) => void;
  grab: (localPoint: THREE.Vector3) => void;
  pull: (localOffset: THREE.Vector3) => void;
  release: () => void;
  grabTargets: THREE.Object3D[];
  space: THREE.Object3D;
  say: (text: string, sec?: number) => void;
  line: () => string | null;
  /** 커서 방향 (-1~1). 눈과 얼굴이 그쪽을 봐요 */
  lookAt: (x: number, y: number) => void;
  /** 누군가 근처에서 움직였어요 (졸다가 깨요) */
  poke: () => void;
};

/** 가장자리가 부드럽게 사라지는 동그란 그라데이션 */
function radialTexture(rgb: string, alpha: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, `rgba(${rgb},${alpha})`);
  grd.addColorStop(0.55, `rgba(${rgb},${alpha * 0.45})`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** ♥ / ❄ / z 글자를 그린 작은 그림 */
function glyphTexture(ch: string, color: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.font = "bold 46px sans-serif";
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

  // 찹쌀떡 재질: 반들반들하되 플라스틱처럼 딱딱하지 않게 (클리어코트 낮게 + 분홍빛 가장자리 sheen)
  const mochi = clay(COLORS.snow, {
    roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.22,
    sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color("#ffd3e2"),
  });
  const glossy = (c: string) => clay(c, { roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.18, sheen: 0.3 });

  // 비율: 머리 크게, 몸 작게 (치비)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 48, 32).scale(1, 0.8, 1).translate(0, 0.35, 0), mochi);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 32).scale(1, 0.93, 1).translate(0, 0.98, 0), mochi);
  squish.add(body, head);
  const soft = [body, head].map((m) => ({ mesh: m, base: (m.geometry.attributes.position.array as Float32Array).slice() }));

  // ── 얼굴 (앞 = +z). face 그룹째로 살짝 돌려서 "쳐다보기" ──
  const face = new THREE.Group();
  face.position.set(0, 0.98, 0);
  squish.add(face);
  const R = 0.42; // 머리 반지름
  const onHead = (x: number, y: number, out = 0) => {
    const z = Math.sqrt(Math.max(0, R * R - x * x - y * y)) + out;
    return new THREE.Vector3(x, y, z);
  };
  const ink = new THREE.MeshStandardMaterial({ color: COLORS.eye, roughness: 0.25, metalness: 0.1 });
  const white = new THREE.MeshBasicMaterial({ color: "#ffffff", depthTest: false });

  type Eye = { root: THREE.Group; ball: THREE.Mesh; base: THREE.Vector3 };
  const eyes: Eye[] = [-0.14, 0.14].map((x) => {
    const root = new THREE.Group();
    const base = onHead(x, 0.03, -0.01);
    root.position.copy(base);
    root.lookAt(root.position.clone().multiplyScalar(2)); // 머리 표면 방향
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.058, 24, 16), ink);
    ball.scale.set(0.85, 1.12, 0.5);
    root.add(ball);
    // 하이라이트 (큰 점 + 작은 점) — 눈동자가 움직여도 빛 반사는 제자리
    const hl1 = new THREE.Mesh(new THREE.CircleGeometry(0.019, 16), white);
    hl1.position.set(0.017, 0.024, 0.032);
    const hl2 = new THREE.Mesh(new THREE.CircleGeometry(0.009, 12), white);
    hl2.position.set(-0.016, -0.02, 0.032);
    hl1.renderOrder = hl2.renderOrder = 10;
    root.add(hl1, hl2);
    face.add(root);
    return { root, ball, base };
  });

  // 웃는 눈 ^^ / 졸린 눈 – –
  const arcGeo = new THREE.TorusGeometry(0.045, 0.012, 8, 20, Math.PI);
  const happyEyes = eyes.map((e) => {
    const m = new THREE.Mesh(arcGeo, ink);
    m.position.copy(e.base).add(new THREE.Vector3(0, -0.005, 0.012));
    m.lookAt(m.position.clone().multiplyScalar(2));
    face.add(m);
    m.visible = false;
    return m;
  });
  const sleepyEyes = eyes.map((e) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.06, 4, 8), ink);
    m.position.copy(e.base).add(new THREE.Vector3(0, -0.012, 0.012));
    m.lookAt(m.position.clone().multiplyScalar(2));
    m.rotateZ(Math.PI / 2);
    face.add(m);
    m.visible = false;
    return m;
  });

  // 입: 웃음(기본) / 활짝 / 오 / 일자
  const mouthPos = onHead(0, -0.1, 0.004);
  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(mouthPos);
    m.lookAt(m.position.clone().multiplyScalar(2));
    face.add(m);
    return m;
  };
  const mouthSmile = mk(new THREE.TorusGeometry(0.035, 0.011, 8, 18, Math.PI), ink);
  mouthSmile.rotateZ(Math.PI);
  const mouthOpenMat = new THREE.MeshStandardMaterial({ color: "#7a3448", roughness: 0.5 });
  const mouthOpen = mk(new THREE.CircleGeometry(0.05, 24, Math.PI, Math.PI), mouthOpenMat); // 아래쪽 반원
  mouthOpen.scale.set(1, 0.85, 1);
  const mouthO = mk(new THREE.TorusGeometry(0.022, 0.011, 8, 18), ink);
  const mouthFlat = mk(new THREE.CapsuleGeometry(0.008, 0.04, 4, 8), ink);
  mouthFlat.rotateZ(Math.PI / 2);
  const mouths = { smile: mouthSmile, open: mouthOpen, o: mouthO, flat: mouthFlat };

  // 볼터치 (부드러운 그라데이션)
  const cheekMat = new THREE.MeshBasicMaterial({ map: radialTexture(COLORS.cheek, 0.85), transparent: true, depthWrite: false });
  const cheeks = [-0.24, 0.24].map((x) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.12), cheekMat);
    c.position.copy(onHead(x, -0.07, 0.006));
    c.lookAt(c.position.clone().multiplyScalar(2));
    face.add(c);
    return c;
  });

  // ── 산타 모자: 3마디 체인 → 끝과 방울이 늦게 따라와요 ──
  const hatMat = glossy(COLORS.hat);
  const trimMat = clay(COLORS.trim, { sheen: 1, sheenRoughness: 0.8, roughness: 0.85, clearcoat: 0 }); // 보송한 털
  const hat = new THREE.Group();
  hat.position.set(0, 1.27, -0.02);
  hat.rotation.z = -0.12;
  squish.add(hat);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.085, 18, 44), trimMat);
  trim.rotation.x = Math.PI / 2;
  hat.add(trim);
  const seg1 = new THREE.Group(), seg2 = new THREE.Group(), seg3 = new THREE.Group();
  const coneA = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.33, 0.26, 32), hatMat);
  coneA.position.y = 0.13;
  seg1.add(coneA);
  seg2.position.y = 0.26;
  const coneB = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.22, 28), hatMat);
  coneB.position.y = 0.11;
  seg2.add(coneB);
  seg3.position.y = 0.22;
  const coneC = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 24), hatMat);
  coneC.position.y = 0.09;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 22, 16), trimMat);
  pom.position.y = 0.2;
  seg3.add(coneC, pom);
  seg2.add(seg3);
  seg1.add(seg2);
  hat.add(seg1);

  // 벙어리장갑 손
  const mittenMat = glossy(COLORS.mitten);
  const mittens = [-1, 1].map((side) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), mittenMat);
    m.position.set(side * 0.42, 0.38, 0.1);
    m.scale.set(0.9, 1, 0.8);
    squish.add(m);
    return m;
  });
  const riders = [face, hat, ...mittens].map((o) => ({ o, base: o.position.clone() }));

  // 접지 그림자 (찌그러지면 넓게, 점프하면 작고 옅게)
  const shadowMat = new THREE.MeshBasicMaterial({ map: radialTexture("20,10,40", 0.45), transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  group.add(shadow);

  // 레이캐스트용 큰 공 (보이지 않음)
  const hitTarget = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hitTarget.position.y = 0.72;
  group.add(hitTarget);

  // 파티클 (♥ ❄ z) — 미리 만들어 두고 재사용
  const tex = { heart: glyphTexture("♥", "#ff8fab"), snow: glyphTexture("❄", "#bfe3ff"), z: glyphTexture("z", "#c9c2ff") };
  const particles = Array.from({ length: 16 }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.heart, transparent: true, depthWrite: false, opacity: 0 }));
    sp.scale.setScalar(0.22);
    sp.visible = false;
    sp.userData = { life: 0, vel: new THREE.Vector3() };
    group.add(sp);
    return sp;
  });
  const burst = (n: number, kind: keyof typeof tex) => {
    if (reducedMotion && kind !== "z") return;
    let made = 0;
    for (const p of particles) {
      if (made >= n) break;
      if (p.userData.life > 0) continue;
      (p.material as THREE.SpriteMaterial).map = tex[kind];
      const slow = kind === "z";
      p.position.set(slow ? 0.3 : (Math.random() - 0.5) * 0.4, 1.35 + Math.random() * 0.15, 0.2);
      p.userData.vel.set(slow ? 0.25 : (Math.random() - 0.5) * 1.4, slow ? 0.45 : 1.2 + Math.random() * 0.9, (Math.random() - 0.2) * 0.4);
      p.scale.setScalar(slow ? 0.16 : 0.22);
      p.userData.life = 1;
      p.visible = true;
      made++;
    }
  };

  // ── 상태 ──
  let s = 1, v = 0; // 키 스프링
  let tilt = 0, tiltV = 0; // 좌우 기울기 스프링
  let jumpY = 0, jumpV = 0; // 점프
  let now = 0;
  let taps: number[] = [];
  let lineUntil = 0, currentLine: string | null = null;
  let pressAt = -1, blush = 0;
  // 눈·표정
  let blinkAt = 2 + Math.random() * 3, blinkT = -1, doubleBlink = false;
  let expr: Expression = "normal", exprUntil = 0;
  let mouthOverride: keyof typeof mouths | null = null;
  const look = new THREE.Vector2(), lookTarget = new THREE.Vector2();
  let lastPointerAt = 0, lastInteractAt = 0, nextIdleAt = 6 + Math.random() * 4;
  let asleep = false, nextZ = 0;
  // 모자 2차 모션
  let hatA = 0, hatV = 0, hatBX = 0, hatBXV = 0;
  // 잡아당기기
  const grabPoint = new THREE.Vector3();
  const pullOff = new THREE.Vector3(), pullVel = new THREE.Vector3(), pullTarget = new THREE.Vector3();
  let grabbing = false, pullActive = false;
  const SIGMA = 0.3;
  const falloff = (x: number, y: number, z: number) => Math.exp(-((x - grabPoint.x) ** 2 + (y - grabPoint.y) ** 2 + (z - grabPoint.z) ** 2) / (2 * SIGMA * SIGMA));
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
    for (const r of riders) r.o.position.copy(r.base).addScaledVector(pullOff, falloff(r.base.x, r.base.y, r.base.z) * 0.85);
  };

  const say = (text: string, sec = 1.8) => {
    currentLine = text;
    lineUntil = now + sec;
  };
  const setExpr = (e: Expression, sec: number) => {
    expr = e;
    exprUntil = now + sec;
  };
  const interact = () => {
    lastInteractAt = now;
    if (asleep) {
      asleep = false;
      setExpr("surprised", 0.7);
      say("앗! 깜빡 졸았다…", 1.6);
    }
  };

  const api: MalangSanta = {
    group,
    hitTarget,
    grabTargets: [body, head],
    space: squish,
    say: (text, sec) => say(text, sec),
    line: () => (now < lineUntil ? currentLine : null),
    lookAt(x, y) {
      lookTarget.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1));
      lastPointerAt = now;
    },
    poke: () => interact(),
    grab(p) {
      interact();
      grabPoint.copy(p);
      grabbing = true;
      pullActive = true;
      pullTarget.set(0, 0, 0);
      pullVel.set(0, 0, 0);
      setExpr("surprised", 99);
    },
    pull(off) {
      pullTarget.copy(off);
      if (pullTarget.length() > 0.55) pullTarget.setLength(0.55); // 찢어지면 안 돼요
    },
    release() {
      if (!grabbing) return;
      grabbing = false;
      if (pullOff.length() > 0.12) {
        setExpr("happy", 0.9);
        say(["으아~ 늘어난다!", "말랑말랑~", "띠용!", "놓으면 돌아가요~"][Math.floor(Math.random() * 4)]);
        playBoing();
      } else setExpr("normal", 0);
    },
    tap() {
      interact();
      v -= 5.5 * amp; // 꾹 눌렸다가 튕겨 올라와요
      tiltV += (Math.random() < 0.5 ? -1 : 1) * 3 * amp;
      setExpr("happy", 0.7);
      burst(4, "heart");
      taps = [...taps.filter((t) => now - t < 0.8), now];
      if (taps.length >= 3) {
        taps = [];
        api.hop("호호호! 눈 선물~");
        burst(10, "snow");
      } else if (Math.random() < 0.55) say(LINES[Math.floor(Math.random() * LINES.length)]);
      playBoing();
    },
    pressStart() {
      pressAt = now;
    },
    pressEnd() {
      pressAt = -1;
    },
    hop(line) {
      interact();
      if (jumpY <= 0.001) {
        v -= 2.2 * amp; // 예비동작: 살짝 눌렸다가
        jumpV = 3.2 * (reducedMotion ? 0.5 : 1);
      }
      setExpr("happy", 1);
      if (line) say(line, 2.2);
    },
    update(dt, t) {
      now = t;
      dt = Math.min(dt, 1 / 30);

      // 키 스프링 + 숨쉬기
      const a = -SPRING.k * (s - 1) - SPRING.c * v;
      v += a * dt;
      s += v * dt;
      const breathe = reducedMotion ? 0 : (asleep ? 0.03 : 0.018) * Math.sin(t * (asleep ? 1.4 : 2.2));
      const sy = THREE.MathUtils.clamp(s + breathe, 0.55, 1.6);
      const sxz = 1 / Math.sqrt(sy);
      squish.scale.set(sxz, sy, sxz);

      // 기울기 스프링 (졸면 고개가 갸웃)
      tiltV += (-160 * (tilt - (asleep ? 0.6 : 0)) - 8 * tiltV) * dt;
      tilt += tiltV * dt;
      squish.rotation.z = tilt * 0.12;

      // 점프
      if (jumpY > 0 || jumpV > 0) {
        jumpV -= 12 * dt;
        jumpY = Math.max(0, jumpY + jumpV * dt);
        if (jumpY === 0 && jumpV < 0) {
          jumpV = 0;
          v -= 3 * amp; // 착지하면 찌그러짐
        }
      }
      squish.position.y = jumpY;

      // 접지 그림자: 찌그러지면 넓게, 뜨면 작고 옅게
      const lift = Math.min(1, jumpY / 0.6);
      shadow.scale.setScalar(sxz * (1 - lift * 0.45));
      shadowMat.opacity = 1 - lift * 0.6;

      // 잡아당기기
      if (pullActive) {
        if (grabbing) pullOff.lerp(pullTarget, Math.min(1, dt * 20));
        else {
          pullVel.addScaledVector(pullOff, -170 * dt).addScaledVector(pullVel, -6.5 * dt);
          pullOff.addScaledVector(pullVel, dt);
          if (pullOff.length() < 0.002 && pullVel.length() < 0.01) {
            pullOff.set(0, 0, 0);
            pullActive = false;
          }
        }
        applyPull();
      }

      // 모자 2차 모션: 몸이 움직이면 끝이 반대로 늦게 휘었다 돌아와요
      const hatInput = -(v * 0.05 + jumpV * 0.03) * amp + tiltV * 0.015 - pullVel.x * 0.25;
      hatV += (-70 * hatA - 5 * hatV) * dt + hatInput * dt * 60 * 0.02;
      hatA += hatV * dt;
      hatBXV += (-60 * hatBX - 4 * hatBXV) * dt - pullVel.z * 0.2 * dt * 60 * 0.02;
      hatBX += hatBXV * dt;
      const sway = reducedMotion ? 0 : Math.sin(t * 1.6) * 0.04;
      seg2.rotation.z = hatA * 0.9 + sway - 0.2;
      seg3.rotation.z = hatA * 1.4 + sway * 1.6 - 0.35;
      seg2.rotation.x = hatBX * 0.8;
      seg3.rotation.x = hatBX * 1.2;
      // 장갑 살랑
      mittens.forEach((m, i) => (m.rotation.z = Math.sin(t * 2 + i * 2) * 0.12 * amp + tilt * 0.08));

      // ── 쳐다보기 / 두리번 ──
      if (now - lastPointerAt > 4 && !asleep && now > nextIdleAt) {
        // 커서가 가만있으면 혼자 두리번거리거나 하품
        nextIdleAt = now + 5 + Math.random() * 5;
        if (Math.random() < 0.3) {
          setExpr("sleepy", 1.2);
          mouthOverride = "o";
          setTimeout(() => (mouthOverride = null), 1200);
        } else lookTarget.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.3) * 0.8);
      }
      if (asleep) lookTarget.set(0, -0.4);
      look.lerp(lookTarget, Math.min(1, dt * 6));
      face.rotation.y = look.x * 0.28;
      face.rotation.x = -look.y * 0.18;
      hat.rotation.y = look.x * 0.12;
      for (const e of eyes) {
        e.ball.position.x = look.x * 0.018;
        e.ball.position.y = look.y * 0.014;
      }

      // 30초 동안 아무도 안 만지면 잠들어요
      if (!asleep && now - lastInteractAt > 30 && now - lastPointerAt > 12) {
        asleep = true;
        say("음냐… 쿨쿨", 2);
      }
      if (asleep && now > nextZ) {
        nextZ = now + 1.6;
        burst(1, "z");
      }

      // 깜빡임 (가끔 두 번 연속)
      if (!asleep && t > blinkAt && blinkT < 0) {
        blinkT = 0;
        doubleBlink = Math.random() < 0.25;
      }
      let open = 1;
      if (blinkT >= 0) {
        blinkT += dt;
        const k = Math.min(1, blinkT / 0.11);
        open = k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2;
        if (k >= 1) {
          if (doubleBlink) {
            doubleBlink = false;
            blinkT = 0;
          } else {
            blinkT = -1;
            blinkAt = t + 2 + Math.random() * 4;
          }
        }
      }

      // ── 표정 적용 ──
      if (now > exprUntil) expr = asleep ? "sleepy" : "normal";
      const big = expr === "surprised" ? 1.3 : 1;
      eyes.forEach((e) => {
        e.root.visible = expr === "normal" || expr === "surprised";
        e.root.scale.set(big, big * Math.max(0.08, open), big);
      });
      happyEyes.forEach((m) => (m.visible = expr === "happy"));
      sleepyEyes.forEach((m) => (m.visible = expr === "sleepy"));
      const mouth: keyof typeof mouths =
        mouthOverride ?? (expr === "happy" ? "open" : expr === "surprised" ? "o" : expr === "sleepy" ? "flat" : "smile");
      for (const [k, m] of Object.entries(mouths)) m.visible = k === mouth;

      // 오래 누르면 볼이 빨개져요
      const pressing = pressAt >= 0 && t - pressAt > 0.5;
      blush += ((pressing ? 1 : 0) - blush) * Math.min(1, dt * 4);
      cheekMat.opacity = 0.75 + blush * 0.25;
      cheeks.forEach((c) => c.scale.setScalar(1 + blush * 0.45));
      if (pressing && Math.random() < dt * 2) burst(1, "heart");

      // 파티클
      for (const p of particles) {
        if (p.userData.life <= 0) continue;
        const isZ = (p.material as THREE.SpriteMaterial).map === tex.z;
        p.userData.life -= dt * (isZ ? 0.5 : 0.9);
        p.position.addScaledVector(p.userData.vel, dt);
        p.userData.vel.y -= (isZ ? 0 : 0.6) * dt;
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
