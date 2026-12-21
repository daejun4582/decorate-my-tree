// 배경 만들기 — 밤하늘 디오라마 / 포근한 방
// ─────────────────────────────────────────────────────────────
// buildBackdrop(테마) 가 돌려주는 것:
//   group      : 장면에 넣을 배경 물체들 (바닥은 userData.floor = true → 소품을 놓을 수 있는 곳)
//   background : 하늘(그라데이션 텍스처) 또는 벽 색
//   fog        : 멀리 있는 것을 흐리게 (디오라마만)
//   update(t)  : 매 프레임 움직임 (별 반짝, 창밖 눈, 줄전구 깜빡)
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { cloneModel, fileOf, HAS_KAYKIT, KAY_SCALE } from "./assets";
import { clay } from "./pastelTree";
import type { RoomTheme } from "./themes";

const CARPET = HAS_KAYKIT ? fileOf("carpet_round_large") : undefined;

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** 세로 그라데이션 텍스처 (하늘) */
function gradientTexture(stops: [string, string, string], w = 4, h = 256) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, stops[0]);
  grd.addColorStop(0.55, stops[1]);
  grd.addColorStop(1, stops[2]);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 동그란 빛 텍스처 (눈송이·달무리·전구 빛에 같이 써요) */
let dotTex: THREE.Texture | null = null;
export function softDot() {
  if (dotTex) return dotTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.4, "rgba(255,255,255,0.55)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c);
  dotTex.colorSpace = THREE.SRGBColorSpace;
  return dotTex;
}

/** 은은하게 퍼지는 빛 (편지 장식 뒤, 줄전구, 달무리) */
export function glowSprite(color = "#fff4d6", opacity = 0.6, additive = true) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softDot(), color, transparent: true, depthWrite: false, opacity, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }),
  );
  sp.renderOrder = -1;
  return sp;
}

/**
 * 통통한 초승달 그림: 무늬 없이 매끈하게, 가운데가 도톰하게 부푼 클레이 느낌
 * 큰 원에서 작은 원을 파낸 모양의 "가장자리까지 거리"로 높이를 만들고, 왼쪽 위 빛으로 명암을 넣어요
 */
let moonTex: THREE.Texture | null = null;
function moonTexture() {
  if (moonTex) return moonTex;
  const S = 384;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const img = g.createImageData(S, S);
  const R = 0.94, r = 0.74, ox = 0.44, oy = -0.24; // 큰 원, 파낼 원과 그 자리
  const fat = (R + Math.hypot(ox, oy) - r) / 2; // 가장 두꺼운 곳의 절반
  const dist = (x: number, y: number) => {
    const a = R - Math.hypot(x, y), b = Math.hypot(x - ox, y - oy) - r;
    const h = Math.max(0.16 - Math.abs(a - b), 0) / 0.16;
    return Math.min(a, b) - h * h * 0.04; // 부드러운 min → 뾰족한 끝이 둥글어져요
  };
  const height = (x: number, y: number) => {
    const t = THREE.MathUtils.clamp(dist(x, y) / fat, 0, 1);
    return fat * Math.sqrt(t * (2 - t));
  };
  const shade = new THREE.Color("#f0ad86"), base = new THREE.Color("#ffdf94"), light = new THREE.Color("#fffbe8");
  const L = new THREE.Vector3(-0.5, -0.6, 0.75).normalize(), n = new THREE.Vector3(), col = new THREE.Color();
  const e = 0.012;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const x = ((px + 0.5) / S) * 2 - 1, y = ((py + 0.5) / S) * 2 - 1;
    const alpha = THREE.MathUtils.clamp(dist(x, y) * (S / 2) * 0.7 + 0.5, 0, 1);
    if (!alpha) continue;
    n.set(height(x - e, y) - height(x + e, y), height(x, y - e) - height(x, y + e), 2 * e).normalize();
    const lit = n.dot(L) * 0.5 + 0.5; // 0 그늘 ~ 1 밝음 (부드럽게)
    if (lit < 0.62) col.lerpColors(shade, base, THREE.MathUtils.smoothstep(lit, 0.12, 0.62));
    else col.lerpColors(base, light, THREE.MathUtils.smoothstep(lit, 0.62, 1));
    const hex = col.getHex(THREE.SRGBColorSpace);
    img.data.set([(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, Math.round(alpha * 255)], (py * S + px) * 4);
  }
  g.putImageData(img, 0, 0);
  moonTex = new THREE.CanvasTexture(c);
  moonTex.colorSpace = THREE.SRGBColorSpace;
  moonTex.anisotropy = 4;
  return moonTex;
}

/** 네 갈래로 반짝이는 별빛 (✦) */
let sparkTex: THREE.Texture | null = null;
function sparkleTexture() {
  if (sparkTex) return sparkTex;
  const S = 128, m = S / 2;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const soft = g.createRadialGradient(m, m, 0, m, m, m * 0.6);
  soft.addColorStop(0, "rgba(255,255,255,0.55)");
  soft.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = soft;
  g.fillRect(0, 0, S, S);
  const ray = g.createRadialGradient(m, m, 0, m, m, m);
  ray.addColorStop(0, "rgba(255,255,255,1)");
  ray.addColorStop(0.35, "rgba(255,255,255,0.95)");
  ray.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = ray;
  g.beginPath();
  g.moveTo(m, 0);
  for (const [x, y] of [[S, m], [m, S], [0, m], [m, 0]]) g.quadraticCurveTo(m + (x - m) * 0.08, m + (y - m) * 0.08, x, y);
  g.fill();
  sparkTex = new THREE.CanvasTexture(c);
  return sparkTex;
}

/** 트리 꼭대기 별 뒤의 빛 + 옆에서 반짝이는 작은 별빛. update(t) 로 천천히 숨 쉬듯 빛나요 */
export function treeStarGlow() {
  const group = new THREE.Group();
  const add = (map: THREE.Texture, color: string, size: number, x: number, y: number, z: number) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    group.add(s);
    return s;
  };
  const halo = add(haloTexture(), "#ffd27a", 3, 0, 0, -0.25);
  const sparks = [add(sparkleTexture(), "#fff6d6", 0.42, 0.44, 0.36, 0.15), add(sparkleTexture(), "#fff6d6", 0.28, -0.5, 0.16, 0.15), add(sparkleTexture(), "#fff6d6", 0.22, 0.4, -0.26, 0.15)];
  const update = (t: number) => {
    halo.material.opacity = 0.78 + 0.16 * Math.sin(t * 1.6);
    sparks.forEach((s, i) => (s.material.opacity = Math.pow(Math.max(0, Math.sin(t * 1.3 + i * 2.1)), 2)));
  };
  update(0.6);
  return { group, update };
}

/** 달무리: 끝이 보이지 않게 아주 천천히 사라지는 빛 */
let haloTex: THREE.Texture | null = null;
function haloTexture() {
  if (haloTex) return haloTex;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    grd.addColorStop(t, `rgba(255,255,255,${(Math.pow(1 - t, 2.6)).toFixed(4)})`);
  }
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

/** 내리는 눈 (box 안에서 떨어지고 다시 위로) */
function snowfall(count: number, box: { x: number; y: number; z: number; cx?: number; cy?: number; cz?: number }, size: number, rnd: () => number) {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = (box.cx ?? 0) + (rnd() - 0.5) * box.x;
    arr[i * 3 + 1] = (box.cy ?? 0) + rnd() * box.y;
    arr[i * 3 + 2] = (box.cz ?? 0) + (rnd() - 0.5) * box.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: softDot(), size, transparent: true, depthWrite: false, opacity: 0.95 }));
  const bottom = box.cy ?? 0, top = bottom + box.y;
  const update = (t: number) => {
    const a = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) - 0.008 - (i % 5) * 0.002;
      if (y < bottom) y = top;
      a.setY(i, y);
      a.setX(i, a.getX(i) + Math.sin(t * 0.8 + i) * 0.0015);
    }
    a.needsUpdate = true;
  };
  return { pts, update };
}

/** 작은 클레이 소나무 (먼 배경용) */
function pine(scale: number, snow: string, green: string) {
  const g = new THREE.Group();
  const leaf = clay(green, { sheen: 0.3 });
  const cap = clay(snow, { sheen: 0.6 });
  [[0.0, 0.9, 1.0], [0.55, 0.7, 0.85], [1.0, 0.5, 0.7]].forEach(([y, r, h], i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), leaf);
    cone.position.y = 0.5 + y + h / 2;
    g.add(cone);
    const top = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.45, 18), cap);
    top.position.y = 0.5 + y + h - h * 0.22 + (i === 2 ? 0.02 : 0);
    g.add(top);
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.6, 10), clay("#b98b7a"));
  trunk.position.y = 0.3;
  g.add(trunk);
  g.scale.setScalar(scale);
  return g;
}

/** 줄전구: 두 점 사이에 늘어진 선 + 반짝이는 전구 */
function stringLights(from: THREE.Vector3, to: THREE.Vector3, sag: number, n: number, colors: string[]) {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const p = from.clone().lerp(to, t);
    p.y -= sag * 4 * t * (1 - t);
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.012, 5), new THREE.MeshBasicMaterial({ color: "#3a2f2a" })));
  const bulbs: { m: THREE.MeshStandardMaterial; s: THREE.Sprite; ph: number }[] = [];
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt((i + 0.5) / n);
    const c = colors[i % colors.length];
    const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), m);
    b.position.copy(p).add(new THREE.Vector3(0, -0.06, 0));
    const s = glowSprite(c, 0.5);
    s.position.copy(b.position);
    s.scale.setScalar(0.55);
    g.add(b, s);
    bulbs.push({ m, s, ph: i * 1.3 });
  }
  const update = (t: number) => {
    for (const b of bulbs) {
      const k = 0.65 + 0.35 * Math.sin(t * 2 + b.ph);
      b.m.emissiveIntensity = 0.9 + k;
      b.s.material.opacity = 0.25 + 0.35 * k;
    }
  };
  return { group: g, update };
}

export type Backdrop = {
  group: THREE.Group;
  background: THREE.Color | THREE.Texture;
  fog: THREE.Fog | null;
  update: (t: number) => void;
};

export function buildBackdrop(theme: RoomTheme, wallHex: string): Backdrop {
  return theme.kind === "outdoor" ? outdoor(theme) : room(theme, wallHex);
}

// ── 밤하늘 디오라마: 떠 있는 눈 섬 + 먼 언덕·소나무 + 달 + 별 ──────────
function outdoor(theme: RoomTheme): Backdrop {
  const g = new THREE.Group();
  const rnd = seeded(42);
  const updates: ((t: number) => void)[] = [];

  // 눈 섬 (말랑한 눈 덩어리 여러 개) — 윗면이 바닥이에요
  const snowMat = clay(theme.snow, { sheen: 0.7, clearcoat: 0.1, roughness: 0.6 });
  const blob = new THREE.SphereGeometry(1, 48, 24);
  const base = new THREE.Mesh(blob, snowMat);
  base.scale.set(3.6, 0.42, 3.6);
  base.position.y = -0.4;
  base.receiveShadow = true;
  base.userData.floor = true;
  g.add(base);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rnd() * 0.2;
    const r = 3.35 + rnd() * 0.25;
    const m = new THREE.Mesh(blob, snowMat);
    m.position.set(Math.cos(a) * r, -0.32, Math.sin(a) * r);
    m.scale.set(0.75 + rnd() * 0.3, 0.34, 0.75 + rnd() * 0.3);
    m.receiveShadow = true;
    m.userData.floor = true;
    g.add(m);
  }
  // 섬 아래쪽 (둥근 바닥)
  const under = new THREE.Mesh(blob, clay(theme.hills, { sheen: 0.4 }));
  under.scale.set(3.3, 1.1, 3.3);
  under.position.y = -0.75;
  g.add(under);

  // 먼 눈 언덕
  const hillMat = clay(theme.hills, { sheen: 0.4, roughness: 0.7 });
  for (const [x, z, sx, sy] of [[-10, -19, 9, 1.8], [7, -21, 11, 2.3], [-1, -26, 15, 2.8], [15, -16, 7, 1.4], [-17, -14, 6, 1.2]]) {
    const h = new THREE.Mesh(blob, hillMat);
    h.position.set(x, -1.6, z);
    h.scale.set(sx, sy, sx * 0.6);
    g.add(h);
  }
  // 먼 소나무
  for (let i = 0; i < 12; i++) {
    const x = (rnd() - 0.5) * 34, z = -13 - rnd() * 8;
    const p = pine(0.5 + rnd() * 0.6, theme.snow, i % 3 ? "#5f8fa0" : "#6b9a8e");
    p.position.set(x, -1.2 + rnd() * 0.5, z);
    g.add(p);
  }
  // 섬 위 작은 소나무 (뒤쪽 가장자리)
  for (const [x, z, s] of [[-2.6, -1.6, 0.55], [2.4, -2.0, 0.45], [-3.0, 0.4, 0.35]]) {
    const p = pine(s, theme.snow, "#6fa79a");
    p.position.set(x, 0, z);
    p.traverse((o) => (o.castShadow = true));
    g.add(p);
  }

  // 달 + 달무리
  // 둘 다 늘 카메라를 보는 스프라이트 + 그리는 순서 고정(별 → 달무리 → 달).
  // 하나만 카메라를 보면 비스듬할 때 서로 뚫고 나와서 달이 가로로 잘려 보여요
  const layer = (map: THREE.Texture, size: number, order: number, extra: THREE.SpriteMaterialParameters = {}) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false, ...extra }));
    s.position.set(-6.5, 6.8, -24);
    s.scale.setScalar(size);
    s.renderOrder = order;
    g.add(s);
  };
  layer(haloTexture(), 13, -3, { color: "#ffe9c4", opacity: 0.6 });
  layer(moonTexture(), 3, -2);

  // 별 (반짝)
  const n = 160, arr = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (rnd() - 0.5) * Math.PI * 1.4, e = 0.15 + rnd() * 0.9, r = 30;
    arr[i * 3] = Math.sin(a) * r * Math.cos(e);
    arr[i * 3 + 1] = 2 + Math.sin(e) * r * 0.6;
    arr[i * 3 + 2] = -Math.cos(a) * r * Math.cos(e) - 4;
    ph[i] = rnd() * 6;
    // 초승달 안쪽(파인 곳)에 별이 비치지 않게 치워요
    if (Math.hypot(arr[i * 3] / -arr[i * 3 + 2] + 6.5 / 24, (arr[i * 3 + 1] - 3) / -arr[i * 3 + 2] - 3.8 / 24) < 0.075) arr[i * 3 + 1] = -60;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  const starMat = new THREE.PointsMaterial({ map: softDot(), size: 0.42, transparent: true, depthWrite: false, fog: false, color: "#fffbe8", toneMapped: false });
  const stars = new THREE.Points(sg, starMat);
  stars.renderOrder = -4; // 달 뒤에
  g.add(stars);
  updates.push((t) => (starMat.opacity = 0.75 + 0.25 * Math.sin(t * 1.7)));
  // 크게 반짝이는 별 몇 개 (✦) — 저마다 다른 때에 빛나요
  [[-11, 9.6, 0.9], [-9.6, 4.6, 0.6], [-3.4, 9.2, 0.7], [-2.6, 5.6, 0.5], [3.2, 9, 0.6], [4.6, 5.4, 0.95], [7.6, 8, 0.7], [10.5, 5, 0.55], [12.5, 9.4, 0.9], [-15, 6.6, 0.7], [16, 6.4, 0.7]].forEach(([x, y, size], i) => {
    const m = new THREE.SpriteMaterial({ map: sparkleTexture(), color: i % 3 ? "#fff4cf" : "#e6e4ff", transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const s = new THREE.Sprite(m);
    s.position.set(x, y, -25);
    s.renderOrder = -4;
    g.add(s);
    updates.push((t) => {
      const k = 0.5 + 0.5 * Math.sin(t * (0.9 + (i % 4) * 0.25) + i * 2.3);
      m.opacity = 0.35 + 0.65 * k;
      s.scale.setScalar(size * (0.8 + 0.35 * k));
    });
  });

  return {
    group: g,
    background: gradientTexture(theme.sky),
    fog: new THREE.Fog(theme.fog, 14, 34),
    update: (t) => updates.forEach((u) => u(t)),
  };
}

// ── 포근한 방: 창밖은 푸른 밤과 내리는 눈, 안은 따뜻한 빛과 줄전구 ─────────
function room(theme: RoomTheme, wallHex: string): Backdrop {
  const g = new THREE.Group();
  const rnd = seeded(7);
  const updates: ((t: number) => void)[] = [];

  const floor = new THREE.Mesh(new THREE.CircleGeometry(10, 48), new THREE.MeshStandardMaterial({ color: theme.floor, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.userData.floor = true;
  g.add(floor);

  const carpet = CARPET && cloneModel(CARPET, "#ffffff", { scale: KAY_SCALE * 1.5 });
  if (carpet) {
    carpet.position.y = 0.005;
    carpet.traverse((o) => (o.userData.floor = true));
    g.add(carpet);
  }

  // 벽 + 아래쪽 징두리 판
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.MeshStandardMaterial({ color: wallHex, roughness: 1 }));
  wall.position.set(0, 7, -5);
  wall.receiveShadow = true;
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(30, 1.4, 0.1), new THREE.MeshStandardMaterial({ color: new THREE.Color(wallHex).offsetHSL(0, -0.03, 0.04), roughness: 0.9 }));
  wainscot.position.set(0, 0.7, -4.95);
  g.add(wall, wainscot);

  // 창문: 둥근 흰 틀 + 밤하늘 + 창밖 눈 + 눈 쌓인 창턱
  const win = new THREE.Group();
  const W = 2.7, H = 2.9;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: gradientTexture(theme.sky) }));
  glass.position.z = -0.02;
  const frameMat = clay("#fbf7f2", { sheen: 0.3, clearcoat: 0.2 });
  const bar = (w: number, h: number, x: number, y: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), frameMat);
    m.position.set(x, y, 0.06);
    win.add(m);
  };
  bar(W + 0.3, 0.18, 0, H / 2 + 0.06);
  bar(0.18, H + 0.3, -W / 2 - 0.06, 0);
  bar(0.18, H + 0.3, W / 2 + 0.06, 0);
  bar(0.08, H, 0, 0);
  bar(W, 0.08, 0, 0.2);
  // 창밖 달 (창에 붙은 판이라 유리와 나란해요. 달무리는 창틀 밖으로 안 나가는 크기)
  const pane = (map: THREE.Texture, size: number, z: number, order: number, extra: THREE.MeshBasicMaterialParameters = {}) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...extra }));
    m.position.set(0.7, 0.9, z);
    m.renderOrder = order;
    win.add(m);
  };
  win.add(glass);
  pane(haloTexture(), 1.3, -0.014, -3, { color: "#ffe9c4", opacity: 0.6 });
  pane(moonTexture(), 0.72, -0.01, -2);
  // 창밖 먼 언덕 (창보다 넓으면 창틀 밖 벽에 삐져나와요)
  const hill = new THREE.Mesh(new THREE.CircleGeometry(W / 2 + 0.04, 40, 0, Math.PI), new THREE.MeshBasicMaterial({ color: theme.hills }));
  hill.position.set(0, -H / 2, -0.015);
  hill.scale.set(1, 0.5, 1);
  win.add(hill);
  // 창밖에 내리는 눈 (창 크기 안에서만)
  const flakes = snowfall(90, { x: W - 0.1, y: H - 0.1, z: 0.01, cy: -H / 2 + 0.05, cz: -0.012 }, 0.07, rnd);
  win.add(flakes.pts);
  updates.push(flakes.update);
  // 창턱 + 쌓인 눈
  const sill = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.16, 0.5), frameMat);
  sill.position.set(0, -H / 2 - 0.1, 0.2);
  const sillSnow = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12), clay("#ffffff", { sheen: 0.8 }));
  sillSnow.scale.set(W / 2 + 0.2, 0.09, 0.2);
  sillSnow.position.set(0, -H / 2 + 0.0, 0.2);
  win.add(sill, sillSnow);
  win.position.set(-3.4, 3.0, -4.9);
  g.add(win);
  // 창 쪽에서 들어오는 푸른 달빛
  const blue = new THREE.PointLight("#8fa8ff", 3, 8);
  blue.position.set(-3.4, 2.8, -3.8);
  g.add(blue);

  // 줄전구 (벽 위쪽을 따라 두 번 늘어짐)
  const l1 = stringLights(new THREE.Vector3(-7, 5.1, -4.85), new THREE.Vector3(0.5, 5.2, -4.85), 0.55, 16, theme.bulbs);
  const l2 = stringLights(new THREE.Vector3(0.5, 5.2, -4.85), new THREE.Vector3(7.5, 5.0, -4.85), 0.5, 15, theme.bulbs);
  g.add(l1.group, l2.group);
  updates.push(l1.update, l2.update);

  // 작은 액자 두 개 (벽이 허전하지 않게)
  for (const [x, y, c] of [[2.7, 3.6, "#f2c6d6"], [4.0, 2.9, "#c9e4dc"]] as const) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.06), clay("#fbf7f2"));
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), new THREE.MeshStandardMaterial({ color: c }));
    art.position.z = 0.04;
    f.add(art);
    f.position.set(x + rnd() * 0.1, y, -4.92);
    g.add(f);
  }

  return { group: g, background: new THREE.Color(wallHex), fog: null, update: (t) => updates.forEach((u) => u(t)) };
}
