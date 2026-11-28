// 파스텔 클레이 트리 — 파일 없이 three.js 코드로 직접 만드는 트리
// ─────────────────────────────────────────────────────────────
// 말랑하게 말린 층 4개 + 물결 가랜드 + 둥근 별 + 기둥.
// 학생들이 AI와 함께 고쳐보기 좋은 곳: PASTEL_PALETTES 색, LAYERS 층 크기/물결 수(lobes)
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { ParametricGeometry } from "three/examples/jsm/geometries/ParametricGeometry.js";

export type PastelPalette = {
  name: string;
  group: "mix" | "solid"; // 섞인 색 / 한 가지 색
  layers: string[]; // 아래 층부터 4개
  garland: string;
  star: string;
  trunk: string;
  balls?: string[]; // 광택 방울 색 (없으면 기본 파스텔 방울)
};

const DEFAULT_BALLS = ["#f4a7a0", "#f6c9de", "#a9e3d3", "#f8d98a", "#ffffff", "#c9c0f5"];

/** 한 가지 색 트리: 같은 색인데 위로 갈수록 아주 살짝 밝게 (층이 구분되게) */
function solid(name: string, base: string, garland = "#fff1d6", trunk = "#e3b3a5"): PastelPalette {
  const c = new THREE.Color(base);
  const layers = [-0.045, -0.015, 0.015, 0.04].map((dl) => "#" + c.clone().offsetHSL(0, 0, dl).getHexString());
  return { name, group: "solid", layers, garland, star: "#f7da7a", trunk };
}

// 학생들이 AI와 색을 추가해 보기 좋은 곳! (키는 영어 소문자만)
export const PASTEL_PALETTES: Record<string, PastelPalette> = {
  // 섞인 색
  lavender: { name: "라벤더 믹스", group: "mix", layers: ["#a5b5f0", "#a8dccf", "#d9c8f3", "#ead7f7"], garland: "#f6dfb4", star: "#f7da7a", trunk: "#e8b9c9" },
  macaron: { name: "마카롱", group: "mix", layers: ["#f7b6c8", "#fbe3a1", "#b8e6d3", "#cfc4f4"], garland: "#ffffff", star: "#f7da7a", trunk: "#e6b8a8" },
  cottoncandy: { name: "솜사탕", group: "mix", layers: ["#a9cdf5", "#c7c3f3", "#f3c2dc", "#ffdce9"], garland: "#fff4e0", star: "#f7da7a", trunk: "#e8b9c9" },
  mint: { name: "민트 그라데이션", group: "mix", layers: ["#6fbfae", "#8fd3c1", "#b6e6d6", "#d6f3ea"], garland: "#fbe6c2", star: "#f7da7a", trunk: "#d9b7a6" },
  strawberry: { name: "딸기 그라데이션", group: "mix", layers: ["#e99bb8", "#f7b0c8", "#ffcadb", "#ffe1ea"], garland: "#fff1d6", star: "#f7da7a", trunk: "#e3b3a5" },
  // 한 가지 색
  mintsolid: solid("민트", "#8fd4bf"),
  strawberrymilk: solid("딸기우유", "#f5abc4"),
  lavendersolid: solid("라벤더", "#c2adf0"),
  sky: solid("하늘", "#9cc8f2"),
  lemon: solid("레몬", "#f6da7c", "#ffffff"),
  peach: solid("복숭아", "#f8b493"),
  snow: solid("눈사람", "#f4f2fb", "#f9b7cc", "#d9b9c4"),
  matcha: solid("말차", "#a7cf88"),
};
export const DEFAULT_PASTEL = "lavender";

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
function puffyLayer({ rTop, rBot, h, lip, lobes }: Layer) {
  const coneEnd = 0.72, roundEnd = 0.93;
  return new ParametricGeometry((u, v, out) => {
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
  }, 96, 40);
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

/** 둥글게 부푼 별 */
function puffyStar(color: string) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.17 : 0.38, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 6, curveSegments: 8 });
  g.center();
  return new THREE.Mesh(g, clay(color, { clearcoat: 0.7, emissive: new THREE.Color(color), emissiveIntensity: 0.12 }));
}

/**
 * 파스텔 클레이 트리 만들기 (높이 약 4.6, 바닥 y=0)
 * 층 메시는 userData.surface = true (편지 장식이 붙는 곳)
 */
export function buildPastelTree(paletteKey: string, showStar = true, baubles = true): THREE.Group {
  const P = PASTEL_PALETTES[paletteKey] ?? PASTEL_PALETTES[DEFAULT_PASTEL];
  const g = new THREE.Group();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.8, 32), clay(P.trunk));
  trunk.position.y = 0.4;
  trunk.castShadow = true;
  trunk.userData.surface = true;
  g.add(trunk);

  LAYERS.forEach((L, i) => {
    const m = new THREE.Mesh(puffyLayer(L), clay(P.layers[i]));
    m.position.y = L.y;
    m.castShadow = m.receiveShadow = true;
    m.userData.surface = true;
    g.add(m);
  });

  // 물결 가랜드 (나선을 위아래로 흔들기)
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 220; i++) {
    const t = i / 220, y = 0.95 + t * (PASTEL_TOP - 1.55), a = t * Math.PI * 2 * 2.3;
    const r = radiusAt(y) + 0.1;
    pts.push(new THREE.Vector3(Math.cos(a) * r, y + 0.12 * Math.sin(a * 3), Math.sin(a) * r));
  }
  const garland = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.07, 10), clay(P.garland, { clearcoat: 0.6 }));
  garland.castShadow = true;
  g.add(garland);

  // 광택 파스텔 방울 (시제품처럼). 자리는 고정 씨앗이라 늘 같은 곳에 달려요
  if (baubles) {
    const balls = P.balls ?? DEFAULT_BALLS;
    const geo = new THREE.SphereGeometry(0.15, 28, 18);
    const mats = balls.map((c) => clay(c, { clearcoat: 0.85, clearcoatRoughness: 0.18, roughness: 0.3, sheen: 0.3 }));
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 16; i++) {
      const y = 0.95 + rnd() * (PASTEL_TOP - 1.7), a = rnd() * Math.PI * 2, r = radiusAt(y) + 0.07;
      const b = new THREE.Mesh(geo, mats[i % mats.length]);
      b.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      b.scale.setScalar(0.8 + rnd() * 0.55);
      b.castShadow = true;
      g.add(b);
    }
  }

  // 구름 같은 눈 받침
  const cloudMat = clay("#fbf6fb", { sheen: 1, clearcoat: 0.12, roughness: 0.55 });
  const blob = new THREE.SphereGeometry(1, 40, 20);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.3, rr = i % 2 ? 1.75 : 1.5;
    const m = new THREE.Mesh(blob, cloudMat);
    m.position.set(Math.cos(a) * rr, 0.06, Math.sin(a) * rr);
    m.scale.set(1.0, 0.32, 1.0);
    m.receiveShadow = true;
    m.userData.floor = true;
    g.add(m);
  }
  const cloud = new THREE.Mesh(blob, cloudMat);
  cloud.scale.set(2.25, 0.34, 2.25);
  cloud.position.y = 0.04;
  cloud.receiveShadow = true;
  cloud.userData.floor = true;
  g.add(cloud);

  if (showStar) {
    const star = puffyStar(P.star);
    star.position.y = PASTEL_TOP + 0.32;
    star.castShadow = true;
    star.name = "pastel-star";
    g.add(star);
  }
  return g;
}
