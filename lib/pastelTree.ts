// 파스텔 클레이 트리 — 파일 없이 three.js 코드로 직접 만드는 트리
// ─────────────────────────────────────────────────────────────
// 말랑하게 말린 층 4개 + 반짝이 줄전구 + 광택 방울 + 둥근 별 + 기둥.
// 학생들이 AI와 함께 고쳐보기 좋은 곳: PASTEL_PALETTES 색, LAYERS 층 크기/물결 수(lobes)
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { ParametricGeometry } from "three/examples/jsm/geometries/ParametricGeometry.js";

export type PastelPalette = {
  name: string;
  group: "gradient" | "mix"; // 그라데이션(한 색) / 믹스(여러 색)
  layers: string[]; // 아래 층부터 4개
  garland: string;
  star: string;
  trunk: string;
  balls?: string[]; // 광택 방울 색 (없으면 기본 파스텔 방울)
};

const DEFAULT_BALLS = ["#f4a7a0", "#f6c9de", "#a9e3d3", "#f8d98a", "#ffffff", "#c9c0f5"];

// 층마다 "눈에 보이는 밝기(휘도)"를 확실히 다르게 (아래 진하게 → 위 밝게).
// HSL 밝기는 색마다 느낌이 달라서(같은 값이어도 분홍은 어둡고 민트·하늘은 밝아 보임) 휘도로 맞춰요.
// 맨 아래층이 0.4 보다 어두우면 핫핑크·진파랑 같은 원색이 돼요 → 파스텔은 0.5 부터
const GRAD_LUMA = [0.51, 0.61, 0.72, 0.84]; // 그라데이션
const MIX_LUMA = [0.56, 0.63, 0.71, 0.8]; // 믹스: 색이 달라서 조금만

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
function luma(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// 주의: three.js 의 setHSL 은 기본이 "선형" 색 공간이라 그대로 쓰면 색이 훨씬 밝게 나와요 → sRGB 로 지정
const hsl = (hue: number, sat: number, light: number) =>
  "#" + new THREE.Color().setHSL(hue / 360, sat, light, THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace);
/** 색상(hue)·채도를 정하고, 원하는 휘도가 나오는 밝기를 찾아요 */
function colorAt(hue: number, sat: number, target: number) {
  let lo = 0.2, hi = 0.97;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (luma(hsl(hue, sat, mid)) < target) lo = mid;
    else hi = mid;
  }
  return hsl(hue, sat, (lo + hi) / 2);
}

/** 그라데이션: 한 가지 색으로, 아래는 진하고 위로 갈수록 밝아요 */
function gradient(name: string, hue: number, sat: number, lumas = GRAD_LUMA, garland = "#fff1d6", trunk = "#e3b3a5"): PastelPalette {
  return { name, group: "gradient", layers: lumas.map((y) => colorAt(hue, sat, y)), garland, star: "#ffe7a3", trunk };
}
/** 믹스: 층마다 다른 색 + 밝기도 조금씩 달라서 옆 층과 섞여 보이지 않아요 */
function mix(name: string, hues: number[], sat: number, garland = "#fff1d6", trunk = "#e6b8a8"): PastelPalette {
  return { name, group: "mix", layers: hues.map((h, i) => colorAt(h, sat, MIX_LUMA[i])), garland, star: "#ffe7a3", trunk };
}

// 학생들이 AI와 색을 추가해 보기 좋은 곳! (키는 영어 소문자만, 색상 각도: 0 빨강 · 60 노랑 · 120 초록 · 210 하늘 · 270 보라 · 330 분홍)
export const PASTEL_PALETTES: Record<string, PastelPalette> = {
  // 그라데이션 (한 색)
  mint: gradient("민트", 164, 0.48, [0.54, 0.63, 0.73, 0.85]),
  strawberry: gradient("딸기우유", 340, 0.8),
  lilac: gradient("라벤더", 262, 0.7),
  sky: gradient("하늘", 210, 0.75),
  lemon: gradient("레몬", 46, 0.88, [0.74, 0.79, 0.84, 0.9], "#ffffff"),
  peach: gradient("복숭아", 22, 0.88, [0.56, 0.64, 0.74, 0.85]),
  matcha: gradient("말차", 95, 0.42, [0.56, 0.64, 0.74, 0.85]),
  snow: gradient("눈꽃", 225, 0.55, [0.6, 0.69, 0.78, 0.88], "#f9b7cc", "#d9b9c4"),
  // 믹스 (여러 색)
  lavender: mix("라벤더 믹스", [228, 165, 265, 290], 0.6),
  macaron: mix("마카롱", [345, 40, 155, 255], 0.7, "#ffffff"),
  cottoncandy: mix("솜사탕", [210, 250, 320, 340], 0.7, "#fff4e0"),
  aurora: mix("오로라", [175, 200, 255, 320], 0.55),
};
export const DEFAULT_PASTEL = "lavender";

/** 예전에 쓰던 색 이름 → 지금 이름 (이미 저장된 트리가 그대로 보이게) */
const PALETTE_ALIASES: Record<string, string> = { mintsolid: "mint", strawberrymilk: "strawberry", lavendersolid: "lilac" };
export const resolvePalette = (key: string) => (PASTEL_PALETTES[key] ? key : PALETTE_ALIASES[key] && PASTEL_PALETTES[PALETTE_ALIASES[key]] ? PALETTE_ALIASES[key] : DEFAULT_PASTEL);

/** 클레이 재질: 살짝 촉촉하고 가장자리가 은은하게 밝아요 */
export const clay = (color: THREE.ColorRepresentation, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
  new THREE.MeshPhysicalMaterial({
    color, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45,
    sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color("#ffffff"), ...extra,
  });

type Layer = { y: number; rTop: number; rBot: number; h: number; lip: number; lobes: number };
// 아래 층부터 (y=밑면 높이, h=높이, lip=밑단 말림 두께, lobes=물결 수)
const LAYERS: Layer[] = [
  { y: 0.55, rTop: 0.55, rBot: 1.65, h: 1.25, lip: 0.2, lobes: 9 },
  { y: 1.45, rTop: 0.45, rBot: 1.35, h: 1.15, lip: 0.18, lobes: 8 },
  { y: 2.3, rTop: 0.35, rBot: 1.05, h: 1.05, lip: 0.16, lobes: 7 },
  { y: 3.1, rTop: 0.02, rBot: 0.75, h: 1.05, lip: 0.14, lobes: 6 },
];
export const PASTEL_TOP = LAYERS[3].y + LAYERS[3].h;

/** 말랑한 층 하나: 위는 원뿔, 밑단은 반원으로 말리고 물결처럼 늘어져요 */
function puffyLayer({ rTop, rBot, h, lip, lobes }: Layer, isTop: boolean) {
  const coneEnd = 0.72, roundEnd = 0.93;
  const SLICES = 96, STACKS = 40;
  const geo = new ParametricGeometry((u, v, out) => {
    const th = u * Math.PI * 2;
    const wave = Math.sin(lobes * th);
    let r: number, y: number;
    if (v <= coneEnd) {
      const t = v / coneEnd;
      r = THREE.MathUtils.lerp(rTop, rBot, Math.pow(t, 0.9)) * (1 + 0.07 * Math.sin(Math.PI * t));
      y = lip + (h - lip) * (1 - t);
    } else if (v <= roundEnd) {
      const s = (v - coneEnd) / (roundEnd - coneEnd);
      const phi = Math.PI / 2 - s * Math.PI; // 위 → 바깥 → 아래
      r = rBot + lip * Math.cos(phi);
      y = lip * Math.sin(phi);
    } else {
      const s = (v - roundEnd) / (1 - roundEnd);
      r = THREE.MathUtils.lerp(rBot, rBot * 0.45, s);
      y = -lip;
    }
    const w = THREE.MathUtils.smoothstep(v, 0.35, 0.8); // 아래로 갈수록 물결이 커짐
    r *= 1 + 0.075 * wave * w;
    y -= 0.09 * (1 - wave) * w;
    out.set(Math.cos(th) * r, y, Math.sin(th) * r);
  }, SLICES, STACKS);

  // 가짜 그늘(AO): 접히고 가려지는 곳을 살짝 어둡게 → 조명과 상관없이 말랑한 입체감
  //  - 층 꼭대기: 윗층 밑단에 덮여서 그늘 (맨 위 층은 제외)
  //  - 말린 밑단 아래쪽 절반 → 점점 어둡게,  밑면 → 가장 어둡게
  const ao = (v: number) => {
    if (v <= coneEnd) {
      const t = v / coneEnd;
      return isTop ? 1 : THREE.MathUtils.lerp(0.62, 1, THREE.MathUtils.smoothstep(t, 0, 0.22));
    }
    if (v <= roundEnd) {
      const s = (v - coneEnd) / (roundEnd - coneEnd);
      return THREE.MathUtils.lerp(1, 0.68, THREE.MathUtils.smoothstep(s, 0.45, 1));
    }
    return 0.55;
  };
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i <= STACKS; i++) {
    const k = ao(i / STACKS);
    for (let j = 0; j <= SLICES; j++) colors.set([k, k, k], (i * (SLICES + 1) + j) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** 나무를 얼마나 띄워서 밑동을 보이게 할지 (밑동 길이) */
const TRUNK_LIFT = 0.42;

/** 나무 밑동: 아래가 살짝 퍼진 둥근 기둥 */
function trunkGeometry(height: number) {
  const pts = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.44, 0),
    new THREE.Vector2(0.47, 0.04),
    new THREE.Vector2(0.4, 0.14),
    new THREE.Vector2(0.33, 0.32),
    new THREE.Vector2(0.3, height - 0.05),
    new THREE.Vector2(0.27, height),
    new THREE.Vector2(0.0, height),
  ];
  return new THREE.LatheGeometry(pts, 40);
}

const BULB_COLORS = ["#ffd38a", "#ffc470", "#ffe2ac"]; // 따뜻한 노란 전구
const CANDY_COLORS = ["#ffb52e", "#ff3f7f", "#2fa4ff", "#2fd07a", "#a45cff"]; // 알록달록 전구
let glowTex: THREE.Texture | null = null;
/** 전구 빛 번짐 (동그란 그라데이션) */
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.35, "rgba(255,255,255,0.45)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/** 높이 y에서 트리 바깥 반지름 (대략) */
function radiusAt(y: number) {
  let r = 0;
  for (const L of LAYERS) {
    const t = 1 - (y - L.y - L.lip) / (L.h - L.lip);
    if (t >= 0 && t <= 1) r = Math.max(r, THREE.MathUtils.lerp(L.rTop, L.rBot, Math.pow(t, 0.9)) * (1 + 0.07 * Math.sin(Math.PI * t)));
  }
  return r;
}

/**
 * 등불처럼 빛나는 동글동글한 별 (뒤 빛은 TreeScene 에서 붙여요)
 *  chub  : 몸통이 얼마나 두툼한지 (0.5 날씬 ~ 0.8 거의 동그라미)
 *  round : 끝이 얼마나 둥근지 (0.1 뾰족 ~ 0.4 아주 둥글)
 */
export function puffyStar(color: string, chub = 0.58, round = 0.22) {
  const OUT = 0.420463; // 별 꼭대기 높이 — 바꾸면 이미 달린 편지 자리도 조금씩 움직여요
  const DEPTH = 0.2, N = 180;
  // 1) 뾰족한 별(꼭짓점 10개)을 round 만큼 바깥으로 불려서 끝을 둥글게 → 각도마다 반지름을 재요
  const tip = 1 - round, dent = chub - round * 0.6;
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? dent : tip;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const seg = new THREE.Vector2(), q = new THREE.Vector2();
  const near = (x: number, y: number) => Math.min(...pts.map((a, i) => {
    seg.copy(pts[(i + 1) % 10]).sub(a);
    q.set(x, y).sub(a);
    return q.addScaledVector(seg, -THREE.MathUtils.clamp(q.dot(seg) / seg.lengthSq(), 0, 1)).length();
  }));
  const raw = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let r = 1.05;
    while (near(c * r, s * r) > round) r -= 0.004;
    return r;
  });
  // 2) 옆과 평균을 내서 움푹한 곳도 부드럽게, 꼭대기가 정확히 OUT 이 되게
  const soft = raw.map((_, i) => { let t = 0; for (let k = -5; k <= 5; k++) t += raw[(i + k + N) % N]; return t / 11; });
  const fit = OUT / soft[N / 4], mean = soft.reduce((x, y) => x + y, 0) / N;
  // 3) 가운데로 갈수록 도톰하게 부풀리기
  const geo = new ParametricGeometry((u, v, out) => {
    const a = u * Math.PI * 2, p = v * Math.PI;
    const at = ((u % 1) + 1) % 1 * N, i = Math.floor(at) % N; // 사이 값은 이어서 (명암 계산에 필요해요)
    const edge = THREE.MathUtils.lerp(soft[i], soft[(i + 1) % N], at - Math.floor(at));
    // 가운데는 동그랗게, 가장자리로 갈수록 별 모양 → 중심에 주름이 안 모여요
    const r = THREE.MathUtils.lerp(mean, edge, THREE.MathUtils.smoothstep(Math.sin(p), 0, 1)) * fit * Math.sin(p);
    out.set(Math.cos(a) * r, Math.sin(a) * r, DEPTH * Math.cos(p));
  }, N, 32);
  // 앞·뒤 한가운데는 점들이 한곳에 모여 방향(노멀)이 없어요 → 정면을 보게 정해 줘요 (안 하면 까만 점이 생겨요)
  const n = geo.attributes.normal, row = N + 1;
  for (let i = 0; i < row; i++) {
    n.setXYZ(i, 0, 0, Math.sign(n.getZ(row + i)) || 1);
    const back = n.count - row + i;
    n.setXYZ(back, 0, 0, Math.sign(n.getZ(back - row)) || -1);
  }
  return new THREE.Mesh(geo, clay(color, { side: THREE.DoubleSide, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, sheen: 0, emissive: new THREE.Color("#ffbd52"), emissiveIntensity: 0.75 }));
}

/**
 * 파스텔 클레이 트리 만들기 (높이 약 4.6, 바닥 y=0)
 * 층 메시는 userData.surface = true (편지 장식이 붙는 곳)
 */
export function buildPastelTree(paletteKey: string, showStar = true, lights = true, snowBase = true, light: { glow: number; bulbs: "warm" | "candy" } = { glow: 1, bulbs: "warm" }): THREE.Group {
  const baubles = true; // 광택 방울은 늘 달아요
  const P = PASTEL_PALETTES[resolvePalette(paletteKey)];
  const root = new THREE.Group();
  // 나무 높이는 눈 받침과 상관없이 같아요. 짧은 밑동이 보이고, 눈 받침을 켜면 구름이 밑동을 덮어요
  const lift = TRUNK_LIFT;
  const g = new THREE.Group(); // 나무 윗부분 (층·가랜드·방울·별)
  g.position.y = lift;
  root.add(g);

  const trunk = new THREE.Mesh(trunkGeometry(0.85 + lift), clay(P.trunk, { sheen: 0.15, clearcoat: 0.1, roughness: 0.6 }));
  trunk.castShadow = trunk.receiveShadow = true;
  trunk.userData.surface = true;
  root.add(trunk);

  LAYERS.forEach((L, i) => {
    // 층 재질: 광택(sheen·clearcoat)을 줄여야 그늘이 살아나요 + 가짜 그늘(vertexColors)
    const mat = clay(P.layers[i], { sheen: 0.15, clearcoat: 0.15, clearcoatRoughness: 0.5, roughness: 0.55, vertexColors: true,
      emissive: new THREE.Color(P.layers[i]), emissiveIntensity: 0.12 }); // 밤 조명에서도 고른 색이 탁해지지 않게 자기 색으로 살짝 빛나요
    const m = new THREE.Mesh(puffyLayer(L, i === LAYERS.length - 1), mat);
    m.position.y = L.y;
    m.castShadow = m.receiveShadow = true;
    m.userData.surface = true;
    g.add(m);
  });

  // 트리 겉면 찾기: 바깥에서 가운데로 광선을 쏴서 처음 닿는 곳 (물결·밑단까지 실제 모양 그대로)
  // → 전구·방울이 나무 속으로 파고들지 않아요
  g.updateMatrixWorld(true);
  const layerMeshes = g.children.filter((o) => o.userData.surface);
  const ray = new THREE.Raycaster();
  const surfaceAt = (y: number, angle: number, out: number) => {
    const dir = new THREE.Vector3(-Math.cos(angle), 0, -Math.sin(angle));
    ray.set(new THREE.Vector3(Math.cos(angle) * 5, y, Math.sin(angle) * 5), dir);
    const hit = ray.intersectObjects(layerMeshes, false)[0];
    if (!hit) return null;
    const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : dir.clone().negate();
    return g.worldToLocal(hit.point.clone()).add(n.multiplyScalar(out)); // g 안 좌표로 (lift 반영)
  };

  // 반짝이 줄전구: 나선을 따라 가는 얇은 전선 + 빛나는 파스텔 전구 (TreeScene 이 userData.bulb 로 깜빡여요)
  if (lights) {
    const candy = light.bulbs === "candy", colors = candy ? CANDY_COLORS : BULB_COLORS;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 260; i++) {
      const t = i / 260, a = t * Math.PI * 2 * 2.3;
      const y = 0.95 + t * (PASTEL_TOP - 1.55) + 0.1 * Math.sin(a * 3);
      const p = surfaceAt(y + lift, a, 0.05); // 광선은 root 좌표라 lift 를 더해요
      if (p) pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 300, 0.012, 5), new THREE.MeshStandardMaterial({ color: "#d9c7a0", roughness: 0.6 })));
    const bulbGeo = new THREE.SphereGeometry(0.055, 14, 10);
    const N = 46;
    for (let i = 0; i < N; i++) {
      const c = colors[i % colors.length];
      const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.4, roughness: 0.3 });
      const b = new THREE.Mesh(bulbGeo, m);
      b.position.copy(curve.getPointAt((i + 0.5) / N));
      b.userData.bulb = (i * 1.7) % (Math.PI * 2);
      b.userData.keepRound = true;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45 }));
      glow.scale.setScalar(0.42);
      b.add(glow);
      g.add(b);
    }
    // 꼬마전구: 트리 곳곳에 박힌 작은 불빛 (점으로 한 번에 그려서 가벼워요)
    let s = 11;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const at: number[] = [];
    for (let i = 0; i < Math.round(110 * light.glow); i++) {
      const p = surfaceAt(0.75 + Math.pow(rnd(), 1.25) * (PASTEL_TOP - 1.05) + lift, rnd() * Math.PI * 2, 0.045);
      if (p) at.push(p.x, p.y, p.z);
    }
    const tint = at.map((_, i) => new THREE.Color(colors[Math.floor(i / 3) % colors.length]).toArray()[i % 3]);
    for (const [size, opacity] of [[0.24, 0.5], [0.075, 1]]) { // 번진 빛 + 알맹이
      const dots = new THREE.Points(
        new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("color", new THREE.Float32BufferAttribute(tint, 3)),
        new THREE.PointsMaterial({ map: glowTexture(), color: candy ? "#ffffff" : size > 0.1 ? "#ffab45" : "#ffe9b8", vertexColors: candy, size, opacity, transparent: true, depthWrite: false, toneMapped: false, blending: candy ? THREE.NormalBlending : THREE.AdditiveBlending }), // 알록달록은 더하면 하얘져서 그냥 칠해요
      );
      dots.userData.twinkle = opacity;
      g.add(dots);
    }
  }

  // 광택 파스텔 방울 (시제품처럼). 자리는 고정 씨앗이라 늘 같은 곳에 달려요
  if (baubles) {
    const balls = P.balls ?? DEFAULT_BALLS;
    const geo = new THREE.SphereGeometry(0.15, 28, 18);
    const mats = balls.map((c) => clay(c, { clearcoat: 0.85, clearcoatRoughness: 0.18, roughness: 0.3, sheen: 0.3 }));
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 16; i++) {
      const y = 0.95 + rnd() * (PASTEL_TOP - 1.7), a = rnd() * Math.PI * 2;
      const size = 0.8 + rnd() * 0.55;
      const p = surfaceAt(y + lift, a, 0.15 * size * 0.9); // 방울 반지름만큼 바깥으로
      if (!p) continue;
      const b = new THREE.Mesh(geo, mats[i % mats.length]);
      b.position.copy(p);
      b.scale.setScalar(size);
      b.castShadow = true;
      b.userData.keepRound = true; // 트리를 통통하게 해도 방울은 동그랗게
      g.add(b);
    }
  }

  // 구름 같은 눈 받침 (옵션)
  if (snowBase) {
  const cloudMat = clay("#fbf6fb", { sheen: 1, clearcoat: 0.12, roughness: 0.55 });
  const blob = new THREE.SphereGeometry(1, 40, 20);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.3, rr = i % 2 ? 1.75 : 1.5;
    const m = new THREE.Mesh(blob, cloudMat);
    m.position.set(Math.cos(a) * rr, 0.14, Math.sin(a) * rr);
    m.scale.set(1.0, 0.4, 1.0);
    m.receiveShadow = true;
    m.userData.floor = true;
    root.add(m);
  }
  const cloud = new THREE.Mesh(blob, cloudMat);
  cloud.scale.set(2.25, 0.46, 2.25);
  cloud.position.y = 0.12;
  cloud.receiveShadow = true;
  cloud.userData.floor = true;
  root.add(cloud);
  }

  if (showStar) {
    const star = puffyStar(P.star);
    star.position.y = PASTEL_TOP + 0.32;
    star.castShadow = true;
    star.name = "pastel-star";
    star.userData.keepRound = true;
    g.add(star);
  }
  return root;
}
