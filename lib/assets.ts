// 3D 에셋 — KayKit Holiday Bits (CC0) 를 기본으로 씁니다.
// ─────────────────────────────────────────────────────────────
// public/models/ 폴더에 KayKit의 .gltf(.bin, 텍스처 포함) 또는 .glb 파일을 넣으면
// `npm run dev` 할 때 lib/asset-manifest.json 이 자동으로 만들어지고
//   - 이름에 "tree" 가 들어간 모델 → 기본 트리로 고를 수 있음
//   - 모든 모델 → 장식으로 트리에 달 수 있음
// 폴더가 비어 있을 때만 아래 FALLBACK 도형(three.js로 만든 임시 모델)을 씁니다.
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import manifest from "./asset-manifest.json";
import { buildPastelTree, DEFAULT_PASTEL } from "./pastelTree";

export type Category = "tree" | "ornament" | "floor" | "room";
export type ModelInfo = { key: string; name: string; file: string; category: Category };
export const MODELS = manifest as ModelInfo[];
export const HAS_KAYKIT = MODELS.length > 0;

/** KayKit 원래 크기 → 장면 크기 (KayKit 트리 높이 약 4 → 3.6) */
export const KAY_SCALE = 0.9;
/** 트리에 다는 장식의 기본 크기 (가장 긴 변) */
export const ORNAMENT_SIZE = 0.42;

// "빈 트리": KayKit 전구 없는 트리에서 잎·기둥만 남기고 원래 장식을 걷어낸 버전
// (나무에 달리는 건 친구들 편지 장식만 보이게!)
const PLAIN_BASE = MODELS.find((m) => m.key === "christmas_tree_withoutlights");
export const PLAIN_TREE_KEY = "christmas_tree_plain";
const PLAIN_SUFFIX = "#plain"; // 별 있는 빈 트리
const PLAIN_NOSTAR_SUFFIX = "#plain-nostar"; // 별 없는 빈 트리

/** 파스텔 클레이 트리 (파일 없이 코드로 만들어요 → lib/pastelTree.ts) */
export const PASTEL_TREE_KEY = "pastel_clay";
const PROC_PASTEL = "proc:pastel";

/** 기본 트리로 고를 수 있는 모델 (파스텔 클레이, 빈 트리를 맨 앞에) */
export const TREE_MODELS: ModelInfo[] = [
  { key: PASTEL_TREE_KEY, name: "파스텔 클레이", file: PROC_PASTEL, category: "tree" as const },
  ...(PLAIN_BASE ? [{ key: PLAIN_TREE_KEY, name: "빈 트리 (추천)", file: PLAIN_BASE.file + PLAIN_SUFFIX, category: "tree" as const }] : []),
  ...MODELS.filter((m) => m.category === "tree"),
];

// KayKit 텍스처(holiday_bits_texture.png)는 8열 × 4행 칸으로 된 그라데이션 팔레트예요.
// 각 칸은 위→아래로 진해지고, 모델은 그 그라데이션으로 둥근 음영을 표현해요.
// 그래서 픽셀 "색"이 아니라 "칸 번호"로 잎/기둥을 골라야 둥근 아랫면(짙은 쪽)까지 남아요.
//   (0,1) 초록→짙은 청록 = 잎   /   (6,1) 갈색 = 기둥
// (christmas_tree_withoutLights 를 칸별로 세어 확인: 잎 336, 기둥 124, 나머지 ~6400 은 방울·사탕·끈)
const TREE_CELLS = new Set(["0,1", "6,1"]);
const STAR_CELL = "2,2"; // 금색 칸 = 꼭대기 별 (높이 3.57~4.03, 반지름 0.24 이하에만 있음)
const ATLAS_COLS = 8;
const ATLAS_ROWS = 4;

/** 잎·기둥(그리고 keepStar 면 별) 칸이 아닌 면(원래 달려 있던 장식)을 지워요 */
function stripOrnaments(src: THREE.Object3D, keepStar: boolean): THREE.Object3D {
  const out = src.clone(true);
  out.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry.clone();
    const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
    if (!uv) return;
    const index = geo.index ? Array.from(geo.index.array) : [...Array(geo.attributes.position.count).keys()];
    const wrap = (x: number) => ((x % 1) + 1) % 1;
    const keep: number[] = [];
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
      // glTF 의 uv 는 v=0 이 텍스처 위쪽이에요 (GLTFLoader 는 flipY=false)
      const u = wrap((uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3);
      const v = wrap((uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3);
      const cell = `${Math.min(ATLAS_COLS - 1, Math.floor(u * ATLAS_COLS))},${Math.min(ATLAS_ROWS - 1, Math.floor(v * ATLAS_ROWS))}`;
      if (TREE_CELLS.has(cell) || (keepStar && cell === STAR_CELL)) keep.push(a, b, c);
    }
    geo.setIndex(keep);
    mesh.geometry = geo;
  });
  return out;
}

export type AssetDef = {
  label: string;
  emoji?: string;
  file?: string; // KayKit 모델 경로
  category: Category;
  defaultColor: string;
  build?: (color: THREE.Color) => THREE.Object3D; // 임시 도형
};

// ── glb/gltf 불러오기 (한 번 불러온 건 저장해두고 복사해서 씀) ─────
// KayKit 모델 98개는 텍스처 하나를 같이 써요. 브라우저 안에서 한 번만 받도록 캐시를 켜요.
THREE.Cache.enabled = true;
const loader = new GLTFLoader();
const cache = new Map<string, THREE.Object3D>();
const pending = new Map<string, Promise<void>>();

export function loadModels(files: string[]): Promise<void> {
  return Promise.all(
    files.map((f) => {
      if (cache.has(f)) return;
      if (f.startsWith("proc:")) {
        // 코드로 만드는 모델은 불러올 파일이 없어요
        pending.set(f, Promise.resolve());
        cache.set(f, buildPastelTree(DEFAULT_PASTEL));
        return;
      }
      const plainSuffix = f.endsWith(PLAIN_SUFFIX) ? PLAIN_SUFFIX : f.endsWith(PLAIN_NOSTAR_SUFFIX) ? PLAIN_NOSTAR_SUFFIX : null;
      if (plainSuffix) {
        // 빈 트리 = 원본 불러온 뒤 장식 걷어내기 (별은 남길 수도 있어요)
        const base = f.slice(0, -plainSuffix.length);
        if (!pending.has(f))
          pending.set(f, loadModels([base]).then(() => {
            const src = cache.get(base);
            if (src) cache.set(f, stripOrnaments(src, plainSuffix === PLAIN_SUFFIX));
          }));
        return pending.get(f);
      }
      if (!pending.has(f))
        pending.set(
          f,
          loader.loadAsync(f).then(
            (g) => void cache.set(f, g.scene),
            (e) => console.warn("[assets] 불러오기 실패", f, e),
          ),
        );
      return pending.get(f);
    }),
  ).then(() => undefined);
}
export const isLoaded = (f: string) => cache.has(f);
/** 불러오기를 시도한 적이 있는지 (실패했어도 true) */
export const wasTried = (f: string) => pending.has(f);

/** 모델을 복사하고, 색을 곱하고(흰색이면 원래 색), 크기를 맞춰요 */
export function cloneModel(file: string, color: string, opts: { size?: number; scale?: number } = {}) {
  const src = cache.get(file);
  if (!src) return null;
  const obj = src.clone(true);
  const tint = new THREE.Color(color);
  const isWhite = tint.r > 0.99 && tint.g > 0.99 && tint.b > 0.99;
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    if (!isWhite) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const tinted = mats.map((mt) => {
        const c = (mt as THREE.MeshStandardMaterial).clone();
        c.color?.multiply(tint);
        return c;
      });
      m.material = Array.isArray(m.material) ? tinted : tinted[0];
    }
  });
  // 크기 맞추기 + 바닥을 y=0, 가운데를 x=z=0 으로
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  // size: 가장 긴 변을 이 길이로 / scale: 원래 크기에 곱하기
  const k = opts.scale ?? (opts.size ?? 0.4) / Math.max(size.x, size.y, size.z);
  const center = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  obj.position.set(-center.x, -box.min.y, -center.z);
  wrap.add(obj);
  wrap.scale.setScalar(k);
  return wrap;
}

// ── 썸네일 (장식 고르는 칸에 보이는 작은 그림) ─────────────────
let thumbRenderer: THREE.WebGLRenderer | null = null;
const thumbs = new Map<string, string>();
export async function modelThumb(file: string): Promise<string> {
  if (thumbs.has(file)) return thumbs.get(file)!;
  await loadModels([file]);
  const obj = cloneModel(file, "#ffffff", { size: 1 });
  if (!obj) return "";
  thumbRenderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  thumbRenderer.setSize(128, 128);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#ffffff", "#666", 2.2));
  const dl = new THREE.DirectionalLight("#fff", 1.5);
  dl.position.set(2, 3, 4);
  scene.add(dl, obj);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.01, 10);
  cam.position.set(1.1, 1.0, 1.6);
  cam.lookAt(0, 0.45, 0);
  thumbRenderer.render(scene, cam);
  const url = thumbRenderer.domElement.toDataURL("image/png");
  thumbs.set(file, url);
  return url;
}

// ── 폴더가 비었을 때만 쓰는 임시 도형 ─────────────────────────
const mat = (color: THREE.ColorRepresentation, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, flatShading: true, ...extra });
const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};
function starShape(outer: number, inner: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}
export function buildStar(color: THREE.ColorRepresentation, size = 1, glow = 0.6) {
  const geo = new THREE.ExtrudeGeometry(starShape(0.35 * size, 0.15 * size), {
    depth: 0.1 * size, bevelEnabled: true, bevelSize: 0.03 * size, bevelThickness: 0.03 * size, bevelSegments: 1,
  });
  geo.center();
  return mesh(geo, mat(color, { emissive: color, emissiveIntensity: glow, metalness: 0.4 }));
}

const FALLBACK: Record<string, AssetDef> = {
  ball: {
    label: "방울", emoji: "🔴", category: "ornament", defaultColor: "#e63946",
    build: (c) => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.IcosahedronGeometry(0.16, 1), mat(c, { metalness: 0.5, roughness: 0.25 })));
      g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 6), mat("#d4af37", { metalness: 0.8 }), 0, 0.17, 0));
      return g;
    },
  },
  gift: {
    label: "선물상자", emoji: "🎁", category: "floor", defaultColor: "#4361ee",
    build: (c) => {
      const g = new THREE.Group();
      const ribbon = mat("#ffd166");
      g.add(mesh(new THREE.BoxGeometry(0.3, 0.26, 0.3), mat(c)));
      g.add(mesh(new THREE.BoxGeometry(0.32, 0.27, 0.06), ribbon));
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.27, 0.32), ribbon));
      return g;
    },
  },
  star: { label: "작은별", emoji: "⭐", category: "ornament", defaultColor: "#ffd34d", build: (c) => buildStar(c, 0.5) },
};

/** 장식 팔레트: KayKit 모델이 있으면 그걸, 없으면 임시 도형 */
export const ASSETS: Record<string, AssetDef> = HAS_KAYKIT
  ? Object.fromEntries(MODELS.map((m) => [m.key, { label: m.name, file: m.file, category: m.category, defaultColor: "#ffffff" }]))
  : FALLBACK;

/** 장식 하나 만들기 (모델이 아직 안 불러와졌으면 null) */
export function createAsset(type: string, color: string): THREE.Object3D | null {
  const def = ASSETS[type] ?? FALLBACK[type];
  if (!def) return null;
  if (def.file)
    return def.category === "ornament"
      ? cloneModel(def.file, color, { size: ORNAMENT_SIZE })
      : cloneModel(def.file, color, { scale: KAY_SCALE });
  return def.build!(new THREE.Color(color));
}

export const fileOf = (type: string) => ASSETS[type]?.file;
/** 트리 모델 파일. 빈 트리는 "꼭대기 별" 설정에 따라 별을 남기거나 지워요 */
export const treeFileOf = (key: string, showStar = true) => {
  const file = TREE_MODELS.find((m) => m.key === key)?.file;
  if (file && key === PLAIN_TREE_KEY && !showStar) return file.slice(0, -PLAIN_SUFFIX.length) + PLAIN_NOSTAR_SUFFIX;
  return file;
};
/** KayKit 트리·파스텔 트리는 자기 별이 있어요. 따로 별을 얹는 건 기본 도형 트리만 */
export const usesOwnStar = (key: string) => key === PASTEL_TREE_KEY || (HAS_KAYKIT && TREE_MODELS.some((m) => m.key === key));
/** "꼭대기 별" 켜고 끄기가 되는 트리 */
export const canToggleStar = (key: string) => key === PASTEL_TREE_KEY || key === PLAIN_TREE_KEY || !usesOwnStar(key);
