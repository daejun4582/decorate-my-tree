"use client";
// 3D 트리 화면 (three.js + KayKit Holiday Bits). 꾸미기 화면과 트리 보기 화면이 같이 씁니다.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  ASSETS, HAS_KAYKIT, KAY_SCALE, ORNAMENT_SIZE, buildStar, cloneModel, createAsset, fileOf, isLoaded, loadModels, treeFileOf,
  PASTEL_TREE_KEY, usesOwnStar, wasTried,
} from "@/lib/assets";
import { buildPastelTree } from "@/lib/pastelTree";
import { getTheme } from "@/lib/themes";
import { buildBackdrop, glowSprite, softDot, treeStarGlow } from "@/lib/backdrop";
import { LIGHTLESS, createBloom } from "@/lib/bloom";
import { setTreeCamera } from "@/lib/treeShot";
import { letterSize, type Decoration, type PublicLetter, type TreeConfig } from "@/lib/types";

/** 꾸미기 도구: 소품 놓기 / 지우개 / 고르기(놓은 소품을 골라 방향·크기·위치 바꾸기) */
export type Tool = { type: string; color: string; scale: number; rotation: number } | "erase" | "select" | null;

type Props = {
  tree: TreeConfig;
  letters?: PublicLetter[];
  mode: "edit" | "view";
  tool?: Tool;
  onPlace?: (d: Decoration) => void;
  onRemove?: (id: string) => void;
  onLetterClick?: (l: PublicLetter) => void;
  selectedId?: string | null; // 고르기 도구로 고른 소품
  onSelect?: (id: string | null) => void;
  onMoveSelected?: (position: [number, number, number]) => void;
};

const CARPET = HAS_KAYKIT ? fileOf("carpet_round_large") : undefined; // 배경(lib/backdrop.ts)에서 써요 — 미리 불러오기용

// KayKit 모델이 없을 때 쓰는 기본 도형 트리 (y=밑면 높이, h=높이, r=밑면 반지름)
const LAYERS = [
  { y: 0.55, h: 1.7, r: 1.55 },
  { y: 1.45, h: 1.45, r: 1.2 },
  { y: 2.25, h: 1.25, r: 0.85 },
];

function seeded(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 10000) / 10000;
}

/** 기본 도형 트리 (KayKit이 없을 때) */
function buildBasicTree(tree: TreeConfig) {
  const g = new THREE.Group();
  const w = tree.treeWidth, h = tree.treeHeight;
  const leafColor = tree.treeColor.toLowerCase() === "#ffffff" ? "#2f8f4e" : tree.treeColor;
  const leaf = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.8, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * w, 0.28 * w, 0.7 * h, 7), new THREE.MeshStandardMaterial({ color: tree.trunkColor, flatShading: true }));
  trunk.position.y = 0.35 * h;
  trunk.castShadow = true;
  g.add(trunk);
  for (const L of LAYERS) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(L.r * w, L.h * h, 9, 1), leaf);
    cone.position.y = (L.y + L.h / 2) * h;
    cone.castShadow = cone.receiveShadow = true;
    g.add(cone);
  }
  return g;
}

export default function TreeScene(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const api = useRef<{ rebuild: () => void } | null>(null);

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // KayKit 홍보 이미지처럼 부드럽게: 톤 매핑 + 방 안 환경광(사방에서 은은한 빛)
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 3.0, 7.6);
    camera.layers.enable(LIGHTLESS);
    const bloom = createBloom(renderer);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.9, 0);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 3.5;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.3;
    controls.maxPolarAngle = 1.5;
    controls.minAzimuthAngle = -1.1;
    controls.maxAzimuthAngle = 1.1;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envMap;
    scene.environmentIntensity = 0.55;
    const hemi = new THREE.HemisphereLight("#fff4e0", "#3a2a30", 0.8);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight("#fff6ea", 1.3);
    sun.position.set(3, 8, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 7, bottom: -2 });
    scene.add(sun);
    const warm = new THREE.PointLight("#ff9a4d", 8, 12);
    warm.position.set(3, 1.5, 2);
    scene.add(warm);
    // 트리에 달린 전구들이 비추는 따뜻한 빛 (앞쪽 양옆과 위)
    const lamps = ([[-2.3, 1.7, 2.7, 1], [2.3, 1.5, 2.7, 0.9], [0, 4.3, 1.9, 0.6]] as const).map(([x, y, z, k]) => {
      const l = new THREE.PointLight("#ffc98f", 0, 9, 1.7);
      l.position.set(x, y, z);
      l.userData.k = k;
      scene.add(l);
      return l;
    });

    let content = new THREE.Group();
    scene.add(content);
    let bulbGlow = 1; // 불빛 세기 (꾸미기에서 골라요)
    let twinkles: THREE.PointsMaterial[] = []; // 꼬마전구
    let bulbs: { m: THREE.MeshStandardMaterial; phase: number }[] = [];
    let letterObjs: THREE.Object3D[] = []; // 편지 장식들
    let popObjs: THREE.Object3D[] = []; // "뿅" 하고 나타나는 중인 것들
    const seen = new Set<string>(); // 이미 나타난 장식/편지 id (다시 그려도 또 뿅 하지 않게)

    // 호버: 편지 장식 위에 이름표 + 빛
    let hovered: THREE.Object3D | null = null;
    const label = document.createElement("div");
    label.className = "letter-label";
    host.appendChild(label);
    const glow = new THREE.PointLight("#fff2b0", 0, 2.5);
    scene.add(glow);

    // 꾸미기 미리보기 (반투명)
    let ghost: THREE.Object3D | null = null;
    let ghostKey = "";
    let snow: THREE.Points | null = null;
    let star: THREE.Object3D | null = null;
    let pastelStar: { obj: THREE.Object3D; update: (t: number) => void } | null = null;
    let fireLevel = 8;
    let selBox: THREE.BoxHelper | null = null;
    let backdropUpdate: (t: number) => void = () => {};

    let decoObjs = new Map<string, THREE.Object3D>();

    const clock = new THREE.Clock();
    const rebuild = () => {
      const { tree, letters = [], mode } = propsRef.current;
      const treeFile = treeFileOf(tree.treeModel, tree.showStar);
      const theme = getTheme(tree.roomTheme);
      const isPastel = tree.treeModel === PASTEL_TREE_KEY;

      // 아직 안 불러온 KayKit 모델이 있으면 불러오고 다시 그리기
      const needed = [
        treeFile, CARPET,
        ...tree.decorations.map((d) => fileOf(d.type)),
        ...letters.map((l) => fileOf(l.ornament)),
      ].filter(Boolean) as string[];
      const toLoad = [...new Set(needed.filter((f) => !wasTried(f)))];
      if (toLoad.length) loadModels(toLoad).then(() => api.current?.rebuild());

      scene.remove(content);
      content = new THREE.Group();
      bulbs = [];
      twinkles = [];
      letterObjs = [];
      popObjs = [];
      hovered = null;
      snow = null;
      star = null;
      pastelStar = null;
      const backdrop = buildBackdrop(theme, tree.bgColor);
      content.add(backdrop.group);
      scene.background = backdrop.background;
      scene.fog = backdrop.fog;
      backdropUpdate = backdrop.update;
      // 둘레는 밤처럼 낮추고, 트리 불빛이 따뜻하게 비춰요 (하얀 빛을 조금 남겨야 고른 색이 살아나요)
      lamps.forEach((l) => (l.intensity = tree.lights ? 2.9 * tree.glow * l.userData.k : 0));
      lamps.forEach((l) => l.color.set(tree.bulbs === "candy" ? "#ffd9c4" : "#ffc98f"));
      bloom.setStrength(tree.lights ? tree.glow : 0.7);
      bulbGlow = tree.glow * (tree.bulbs === "candy" ? 0.6 : 1); // 색 전구는 너무 밝으면 하얗게 보여요
      sun.intensity = tree.lights ? 0.85 : 1.2;
      sun.color.set("#fff4ec");
      // 그늘을 채우는 빛은 약하게: 밤하늘 쪽만 살짝 푸르게 (진한 보라면 분홍·보라·하늘색 그늘이 안 보여요)
      const outdoor = theme.kind === "outdoor";
      hemi.color.set(outdoor ? "#c9d3ff" : "#fff1e2");
      hemi.groundColor.set(outdoor ? "#77739e" : "#b09a94");
      hemi.intensity = isPastel ? 0.42 : 0.6; // KayKit 트리는 초록이 진해서 조금 더 밝게
      scene.environmentIntensity = isPastel ? 0.2 : 0.3;
      scene.backgroundIntensity = 0.8; // 하늘을 조금 더 깊은 밤으로
      renderer.toneMappingExposure = 1.0;
      fireLevel = theme.fire * 0.3;
      selBox = null;
      decoObjs = new Map();

      const w = tree.treeWidth, h = tree.treeHeight;

      // ── 트리 ──
      const treeObj = isPastel
        ? buildPastelTree(tree.pastelPalette, tree.showStar, tree.lights, tree.pastelBase, tree)
        : (treeFile && isLoaded(treeFile) && cloneModel(treeFile, tree.treeColor, { scale: 1 })) ||
          (treeFile && !wasTried(treeFile) ? null : buildBasicTree(tree)); // KayKit 불러오는 중이면 잠깐 비워둠
      const surfaces: THREE.Object3D[] = [];
      let top = 3.6 * h;
      if (treeObj) {
        if (isPastel) {
          treeObj.scale.set(0.82 * w, 0.82 * h, 0.82 * w); // KayKit 트리와 비슷한 키로
          // 방울·별은 찌그러지지 않게 크기를 되돌려요 (트리만 통통·길쭉해지게)
          const k = Math.cbrt(w * w * h);
          treeObj.traverse((o) => {
            if (o.userData.keepRound) o.scale.multiply(new THREE.Vector3(k / w, k / h, k / w));
          });
        }
        else if (treeFile && isLoaded(treeFile)) treeObj.scale.set(KAY_SCALE * w, KAY_SCALE * h, KAY_SCALE * w);
        treeObj.traverse((o) => {
          // 파스텔 트리 줄전구도 깜빡이게
          if (typeof o.userData.bulb === "number") bulbs.push({ m: (o as THREE.Mesh).material as THREE.MeshStandardMaterial, phase: o.userData.bulb });
          if (o.userData.twinkle) twinkles.push((o as THREE.Points).material as THREE.PointsMaterial);
          if (!(o as THREE.Mesh).isMesh) return;
          // 파스텔 트리는 층·기둥만 표면 (가랜드·별 제외), 나머지 트리는 전체
          if (!isPastel) o.userData.surface = true;
          if (o.userData.surface) surfaces.push(o);
        });
        content.add(treeObj);
        content.updateMatrixWorld(true);
        top = new THREE.Box3().setFromObject(treeObj).max.y;
        // 별빛은 키를 잰 다음에 붙여요 (빛까지 키로 재면 이미 달린 편지 자리가 달라져요)
        const s = treeObj.getObjectByName("pastel-star");
        if (s) {
          const g = treeStarGlow();
          s.add(g.group);
          pastelStar = { obj: s, update: g.update };
        }
      }

      // 트리 겉면의 한 점 찾기: 바깥에서 가운데 쪽으로 광선을 쏴서 처음 닿는 곳
      const ray = new THREE.Raycaster();
      const surfacePoint = (y: number, angle: number, offset: number) => {
        const dir = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
        ray.set(new THREE.Vector3(Math.sin(angle) * 8, y, Math.cos(angle) * 8), dir);
        const hit = ray.intersectObjects(surfaces, false)[0];
        return hit ? hit.point.add(dir.multiplyScalar(-offset)) : null;
      };

      // KayKit 트리는 자기 별이 있어요 (빈 트리도 "꼭대기 별"을 켜면 KayKit 별을 남겨요)
      if (tree.showStar && !usesOwnStar(tree.treeModel)) {
        star = buildStar(tree.starColor, 0.8, 0.5);
        star.position.y = top + 0.15;
        content.add(star);
      }

      if (tree.lights && surfaces.length && !isPastel) {
        const colors = ["#ff4d4d", "#ffd34d", "#4dd2ff", "#7dff6a", "#ff7de9"];
        const N = 50;
        for (let i = 0; i < N; i++) {
          const t = i / N;
          const p = surfacePoint(top * (0.18 + t * 0.7), t * Math.PI * 2 * 5, 0.02);
          if (!p) continue;
          const m = new THREE.MeshStandardMaterial({ color: colors[i % 5], emissive: colors[i % 5], emissiveIntensity: 1.5 });
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), m);
          b.position.copy(p);
          content.add(b);
          bulbs.push({ m, phase: (i * 1.7) % (Math.PI * 2) });
        }
      }

      // ── 장식 ──
      const now = clock.getElapsedTime();
      const pop = (o: THREE.Object3D, id: string) => {
        o.userData.baseScale = o.scale.x;
        if (!seen.has(id)) {
          seen.add(id);
          o.userData.popStart = now;
          o.scale.setScalar(0.001);
          popObjs.push(o);
        }
      };
      for (const d of tree.decorations) {
        const o = createAsset(d.type, d.color);
        if (!o) continue;
        o.scale.multiplyScalar(d.scale);
        // 실제 자리로 저장된 소품은 그대로 (트리 키·통통함을 바꿔도 안 움직여요), 예전 데이터만 트리 크기에 비례
        if (d.abs) o.position.set(d.position[0], d.position[1], d.position[2]);
        else o.position.set(d.position[0] * w, d.position[1] * h, d.position[2] * w);
        // 고른 방향을 그대로 (예전 데이터는 트리 바깥쪽을 보게)
        o.rotation.y = d.rotation ?? Math.atan2(o.position.x, o.position.z);
        o.traverse((c) => (c.userData.decoId = d.id));
        content.add(o);
        decoObjs.set(d.id, o);
        pop(o, d.id);
      }
      const selId = propsRef.current.selectedId;
      if (mode === "edit" && selId && decoObjs.has(selId)) {
        selBox = new THREE.BoxHelper(decoObjs.get(selId)!, "#ff5fa2");
        content.add(selBox);
      }

      // ── 편지 = 친구가 고른 KayKit 장식 ──
      // 자리 정하기: 편지마다 후보 자리를 여러 개 뽑고, 이미 달린 편지들과 가장 멀리 떨어진 곳을 골라요.
      // (편지 id로 정해서 다시 열어도 같은 자리, 먼저 달린 편지는 자리가 안 바뀌어요)
      const placed: { p: THREE.Vector3; s: number }[] = [];
      letters.forEach((l) => {
        const orn = createAsset(l.ornament, "#ffffff");
        if (!orn) return; // 모델 불러오는 중 → 다 불러오면 다시 그려짐
        const rnd = seeded(l.id);
        const size = letterSize(l.size);
        let best: THREE.Vector3 | null = null;
        let bestAngle = 0;
        let bestScore = -Infinity;
        for (let k = 0; k < 16; k++) {
          const angle = (rnd() - 0.5) * 2.5; // 카메라가 보는 앞쪽 위주
          const yr = 0.18 + rnd() * 0.62;
          const p = surfacePoint(top * yr, angle, ORNAMENT_SIZE * 0.45 * size);
          if (!p) continue;
          let score: number;
          if (!placed.length) score = -Math.abs(angle) - Math.abs(yr - 0.45); // 첫 편지는 정면 가운데쯤
          else score = Math.min(...placed.map((q) => p.distanceTo(q.p) - 0.18 * (q.s + size)));
          if (score > bestScore) [best, bestScore, bestAngle] = [p, score, angle];
        }
        const p = best ?? new THREE.Vector3(0, top * 0.5, 1.2);
        placed.push({ p, s: size });
        const holder = new THREE.Group(); // 흔들림/호버용 손잡이
        orn.position.y = -ORNAMENT_SIZE * 0.5;
        const halo = glowSprite("#fff1cc", 0.4, false); // 더하기 빛이 아니라 은은하게 (트리가 뿌옇게 안 보이게)
        halo.scale.setScalar(ORNAMENT_SIZE * 1.7);
        halo.position.set(0, -ORNAMENT_SIZE * 0.45, -0.08);
        holder.add(halo, orn);
        holder.position.copy(p);
        holder.rotation.y = bestAngle;
        holder.scale.setScalar(1.15 * size); // 편지 장식은 조금 크게 (뒤에 은은한 빛이 있어서 작아도 잘 보여요)
        holder.userData.phase = rnd() * 6;
        holder.userData.baseY = p.y;
        holder.userData.from = l.from;
        holder.userData.halo = halo;
        holder.traverse((c) => (c.userData.letter = l));
        content.add(holder);
        letterObjs.push(holder);
        pop(holder, "letter-" + l.id);
      });

      if (tree.snow) {
        const n = 500;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          arr[i * 3] = (Math.random() - 0.5) * 14;
          arr[i * 3 + 1] = Math.random() * 8;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 10;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
        snow = new THREE.Points(geo, new THREE.PointsMaterial({ map: softDot(), color: "#ffffff", size: 0.12, transparent: true, depthWrite: false, opacity: 0.9 }));
        content.add(snow);
      }

      renderer.domElement.style.cursor = mode === "edit" ? "crosshair" : "grab";
      // 점과 빛 그림은 번짐 계산에서 빼요 (lib/bloom.ts)
      content.traverse((o) => { if ((o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) o.layers.set(LIGHTLESS); });
      scene.add(content);
    };
    api.current = { rebuild };
    rebuild();

    // ── 클릭 (드래그와 구분) ─────────────────────────────
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let down: { x: number; y: number } | null = null;
    const pick = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObjects(content.children, true);
    };
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      down = null;
      const p = propsRef.current;
      const hits = pick(e);
      const letterHit = hits.find((x) => x.object.userData.letter);
      if (letterHit && p.onLetterClick) return p.onLetterClick(letterHit.object.userData.letter);
      if (p.mode !== "edit" || !p.tool) return;
      if (p.tool === "erase") {
        const d = hits.find((x) => x.object.userData.decoId);
        if (d) p.onRemove?.(d.object.userData.decoId);
        return;
      }
      if (p.tool === "select") {
        // 소품을 누르면 고르기, 고른 상태에서 바닥을 누르면 그 자리로 옮기기
        const d = hits.find((x) => x.object.userData.decoId);
        if (d) return p.onSelect?.(d.object.userData.decoId);
        const floorHit = hits.find((x) => x.object.userData.floor);
        if (p.selectedId && floorHit) {
          const pt = floorHit.point;
          return p.onMoveSelected?.([+pt.x.toFixed(3), 0.01, +pt.z.toFixed(3)]);
        }
        return p.onSelect?.(null);
      }
      // 트리에 다는 장식은 트리(또는 바닥)에, 선물·가구는 바닥에만
      const onTree = (ASSETS[p.tool.type]?.category ?? "ornament") === "ornament";
      const hit = hits.find((x) => x.object.userData.floor || (onTree && x.object.userData.surface));
      if (!hit) return;
      const pt = hit.point.clone();
      if (hit.object.userData.floor) pt.y = 0.01;
      else if (hit.face) pt.add(hit.face.normal.clone().transformDirection(hit.object.matrixWorld).multiplyScalar(0.05));
      p.onPlace?.({
        id: Math.random().toString(36).slice(2, 10),
        type: p.tool.type,
        color: p.tool.color,
        scale: p.tool.scale,
        rotation: p.tool.rotation,
        position: [+pt.x.toFixed(3), +pt.y.toFixed(3), +pt.z.toFixed(3)],
        abs: true,
      });
    };
    const setGhost = (p: Props) => {
      const t = p.mode === "edit" && p.tool && typeof p.tool === "object" ? p.tool : null;
      const key = t ? `${t.type}|${t.color}|${t.scale}` : "";
      if (key === ghostKey) return;
      ghostKey = key;
      if (ghost) scene.remove(ghost);
      ghost = null;
      if (!t) return;
      const o = createAsset(t.type, t.color);
      if (!o) {
        ghostKey = ""; // 아직 모델이 없으면 불러오고 다음에 다시
        const f = fileOf(t.type);
        if (f) loadModels([f]);
        return;
      }
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mt) => {
          const x = mt.clone();
          Object.assign(x, { transparent: true, opacity: 0.5, depthWrite: false });
          return x;
        });
        m.material = Array.isArray(m.material) ? mats : mats[0];
        m.castShadow = false;
      });
      o.scale.multiplyScalar(t.scale);
      o.visible = false;
      ghost = o;
      scene.add(o);
    };
    const onMove = (e: PointerEvent) => {
      const p = propsRef.current;
      if (p.mode === "view") {
        if (e.buttons) return;
        const hit = pick(e).find((x) => x.object.userData.letter);
        let o: THREE.Object3D | null = hit?.object ?? null;
        while (o && !letterObjs.includes(o)) o = o.parent;
        hovered = o;
        renderer.domElement.style.cursor = o ? "pointer" : "grab";
        return;
      }
      // 꾸미기: 놓일 자리에 반투명 미리보기
      setGhost(p);
      if (!ghost || e.buttons || !p.tool || typeof p.tool !== "object") {
        if (ghost) ghost.visible = false;
        return;
      }
      const onTree = (ASSETS[p.tool.type]?.category ?? "ornament") === "ornament";
      const hit = pick(e).find((x) => x.object.userData.floor || (onTree && x.object.userData.surface));
      ghost.visible = !!hit;
      if (hit) {
        ghost.position.copy(hit.point);
        if (hit.object.userData.floor) ghost.position.y = 0.01;
        ghost.rotation.y = p.tool.rotation; // 고른 방향 그대로 미리보기
      }
    };
    const onLeave = () => {
      hovered = null;
      if (ghost) ghost.visible = false;
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    const resize = () => {
      const { clientWidth: cw, clientHeight: ch } = host;
      renderer.setSize(cw, ch);
      camera.aspect = cw / Math.max(ch, 1);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    if (camera.aspect < 0.75) { // 세로로 긴 폰 화면: 넓게, 조금 멀리서 (트리가 화면을 꽉 채우면 답답해요)
      camera.fov = 46;
      controls.maxDistance = 16;
      camera.position.set(0, 3.7, 12.2 * Math.max(1, propsRef.current.tree.treeWidth, propsRef.current.tree.treeHeight));
      camera.updateProjectionMatrix();
    } else if (host.clientWidth < 600) camera.position.set(0, 3.4, 10.5);

    renderer.setAnimationLoop(() => {
      const t = clock.getElapsedTime();
      for (const b of bulbs) b.m.emissiveIntensity = (1.5 + Math.max(0, Math.sin(t * 2 + b.phase)) * 1.6) * bulbGlow;
      twinkles.forEach((m, i) => (m.opacity = (i % 2 ? 0.92 : 0.45) + 0.08 * Math.sin(t * 1.8 + i)));
      // 뿅! (살짝 튕기며 커지기)
      popObjs = popObjs.filter((o) => {
        const k = Math.min(1, (t - o.userData.popStart) / 0.45);
        const back = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); // easeOutBack
        o.scale.setScalar(Math.max(0.001, o.userData.baseScale * back));
        return k < 1;
      });
      // 편지 장식: 살랑살랑 + 호버하면 떠오르고 커짐
      for (const o of letterObjs) {
        o.rotation.z = Math.sin(t * 1.5 + o.userData.phase) * 0.1;
        if (popObjs.includes(o)) continue;
        const on = o === hovered;
        const target = o.userData.baseScale * (on ? 1.3 : 1);
        o.scale.setScalar(THREE.MathUtils.lerp(o.scale.x, target, 0.2));
        o.position.y = THREE.MathUtils.lerp(o.position.y, o.userData.baseY + (on ? 0.12 : 0), 0.2);
      }
      for (const o of letterObjs) {
        const halo = o.userData.halo as THREE.Sprite | undefined;
        if (halo) (halo.material as THREE.SpriteMaterial).opacity = 0.22 + 0.1 * Math.sin(t * 2 + o.userData.phase);
      }
      if (selBox) selBox.update();
      backdropUpdate(t);

      glow.intensity = THREE.MathUtils.lerp(glow.intensity, hovered ? 0.4 : 0, 0.15); // 살짝만 (세게 하면 번짐이 겹쳐서 눈이 부셔요)
      if (hovered) {
        glow.position.copy(hovered.position).add(new THREE.Vector3(0, 0.2, 0).addScaledVector(hovered.position.clone().setY(0).normalize(), 1.25)); // 장식에 바짝 붙이면 하얗게 타요
        const v = hovered.position.clone().add(new THREE.Vector3(0, 0.45, 0)).project(camera);
        label.textContent = `💌 From. ${hovered.userData.from || "비밀 🤫"}`;
        label.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * host.clientWidth}px, ${((1 - v.y) / 2) * host.clientHeight}px)`;
        label.style.opacity = "1";
      } else label.style.opacity = "0";
      if (star) star.rotation.y = t * 0.8;
      if (pastelStar) {
        pastelStar.obj.rotation.y = Math.sin(t * 0.7) * 0.3; // 살짝 갸웃갸웃 → 빛이 흘러요
        pastelStar.update(t);
      }
      if (snow) {
        const a = snow.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) {
          let y = a.getY(i) - 0.012;
          if (y < 0) y = 8;
          a.setY(i, y);
          a.setX(i, a.getX(i) + Math.sin(t + i) * 0.002);
        }
        a.needsUpdate = true;
      }
      warm.intensity = fireLevel ? fireLevel + Math.sin(t * 7) * 0.6 + Math.sin(t * 13) * 0.4 : 0; // 벽난로처럼 일렁임
      controls.update();
      renderer.render(scene, camera);
      bloom.render(scene, camera);
      bloom.watch(performance.now());
    });

    // 📸 인스타 스토리용 사진: 정면에서 세로로 한 장 찍고 화면은 원래대로
    const snap = (w: number, h: number, wide = false) => {
      const cam = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
      const k = Math.max(1, propsRef.current.tree.treeHeight); // 키 큰 트리는 더 멀리서 (별이 제목에 안 가리게)
      cam.position.set(0, 2.3 * k + 1.45, 12 * k);
      cam.lookAt(0, 2.3 * k, 0);
      if (wide) { cam.position.set(0, 2.1 * k + 0.7, 8.6 * k); cam.lookAt(0, 2.12 * k, 0); cam.setViewOffset(w, h, -w * 0.24, 0, w, h); }
      cam.layers.enable(LIGHTLESS);
      const ratio = renderer.getPixelRatio(), out = document.createElement("canvas");
      out.width = w; out.height = h;
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      renderer.render(scene, cam);
      bloom.render(scene, cam);
      out.getContext("2d")!.drawImage(renderer.domElement, 0, 0); // 그린 직후에 바로 옮겨야 해요
      renderer.setPixelRatio(ratio);
      resize();
      renderer.render(scene, camera);
      bloom.render(scene, camera);
      return out;
    };
    if (propsRef.current.mode === "view") setTreeCamera(snap);

    return () => {
      setTreeCamera(null);
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
      bloom.dispose();
      envMap.dispose();
      pmrem.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      api.current = null;
      label.remove();
    };
  }, []);

  useEffect(() => {
    api.current?.rebuild();
  }, [props.tree, props.letters, props.mode, props.selectedId]);

  return <div ref={hostRef} className="scene" />;
}
