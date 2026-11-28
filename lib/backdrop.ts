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
  const moon = new THREE.Mesh(new THREE.CircleGeometry(1.1, 48), new THREE.MeshBasicMaterial({ color: "#fff6d8", fog: false }));
  moon.position.set(-6.5, 6.8, -24);
  const halo = glowSprite("#fff0c8", 0.55);
  halo.material.fog = false;
  halo.position.copy(moon.position).add(new THREE.Vector3(0, 0, -0.1));
  halo.scale.setScalar(8);
  g.add(halo, moon);

  // 별 (반짝)
  const n = 160, arr = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (rnd() - 0.5) * Math.PI * 1.4, e = 0.15 + rnd() * 0.9, r = 30;
    arr[i * 3] = Math.sin(a) * r * Math.cos(e);
    arr[i * 3 + 1] = 2 + Math.sin(e) * r * 0.6;
    arr[i * 3 + 2] = -Math.cos(a) * r * Math.cos(e) - 4;
    ph[i] = rnd() * 6;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  const starMat = new THREE.PointsMaterial({ map: softDot(), size: 0.5, transparent: true, depthWrite: false, fog: false, color: "#fffbe8" });
  g.add(new THREE.Points(sg, starMat));
  updates.push((t) => (starMat.opacity = 0.75 + 0.25 * Math.sin(t * 1.7)));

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
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: "#fff4cf" }));
  moon.position.set(0.85, 1.05, -0.01);
  const moonGlow = glowSprite("#fff0c8", 0.5);
  moonGlow.position.copy(moon.position);
  moonGlow.scale.setScalar(1.8);
  win.add(glass, moonGlow, moon);
  // 창밖 먼 언덕
  const hill = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40, 0, Math.PI), new THREE.MeshBasicMaterial({ color: theme.hills }));
  hill.position.set(-0.6, -H / 2, -0.015);
  hill.scale.set(1, 0.35, 1);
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
