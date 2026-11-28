"use client";
// 3D 트리 화면 (three.js + KayKit Holiday Bits). 꾸미기 화면과 트리 보기 화면이 같이 씁니다.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  ASSETS, HAS_KAYKIT, KAY_SCALE, ORNAMENT_SIZE, buildStar, cloneModel, createAsset, fileOf, isLoaded, loadModels, treeFileOf, wasTried,
} from "@/lib/assets";
import type { Decoration, PublicLetter, TreeConfig } from "@/lib/types";

export type Tool = { type: string; color: string; scale: number } | "erase" | null;

type Props = {
  tree: TreeConfig;
  letters?: PublicLetter[];
  mode: "edit" | "view";
  tool?: Tool;
  onPlace?: (d: Decoration) => void;
  onRemove?: (id: string) => void;
  onLetterClick?: (l: PublicLetter) => void;
};

const CARPET = HAS_KAYKIT ? fileOf("carpet_round_large") : undefined;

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

function buildRoom(bg: string) {
  const room = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshStandardMaterial({ color: "#6b4a3a", roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.userData.floor = true;
  room.add(floor);

  const carpet = CARPET && cloneModel(CARPET, "#ffffff", { scale: KAY_SCALE * 1.5 });
  if (carpet) {
    carpet.position.y = 0.005;
    carpet.traverse((o) => (o.userData.floor = true));
    room.add(carpet);
  } else {
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshStandardMaterial({ color: "#a83232", roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.01;
    rug.receiveShadow = true;
    rug.userData.floor = true;
    room.add(rug);
  }

  const wallColor = new THREE.Color(bg).offsetHSL(0, 0, 0.12);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.MeshStandardMaterial({ color: wallColor, roughness: 1 }));
  wall.position.set(0, 7, -5);
  wall.receiveShadow = true;
  // 창문 (밖은 눈 오는 밤)
  const win = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.15), new THREE.MeshStandardMaterial({ color: "#4a2f22" }));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.9), new THREE.MeshBasicMaterial({ color: "#14204a" }));
  glass.position.z = 0.08;
  const barV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.9, 0.05), frame.material);
  const barH = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.05), frame.material);
  barV.position.z = barH.position.z = 0.1;
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.25, 20), new THREE.MeshBasicMaterial({ color: "#fff6c9" }));
  moon.position.set(0.6, 0.8, 0.09);
  win.add(frame, glass, barV, barH, moon);
  const rnd = seeded("stars");
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Mesh(new THREE.CircleGeometry(0.02 + rnd() * 0.02, 5), new THREE.MeshBasicMaterial({ color: "#fff" }));
    s.position.set((rnd() - 0.5) * 2.1, (rnd() - 0.5) * 2.7, 0.09);
    win.add(s);
  }
  win.position.set(-3.6, 3.8, -4.9);
  room.add(wall, win);
  return room;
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
    scene.add(new THREE.HemisphereLight("#fff4e0", "#3a2a30", 0.8));
    const sun = new THREE.DirectionalLight("#fff6ea", 1.3);
    sun.position.set(3, 8, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 7, bottom: -2 });
    scene.add(sun);
    const warm = new THREE.PointLight("#ff9a4d", 8, 12);
    warm.position.set(3, 1.5, 2);
    scene.add(warm);

    let content = new THREE.Group();
    scene.add(content);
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

    const clock = new THREE.Clock();
    const rebuild = () => {
      const { tree, letters = [], mode } = propsRef.current;
      const treeFile = treeFileOf(tree.treeModel);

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
      letterObjs = [];
      popObjs = [];
      hovered = null;
      snow = null;
      star = null;
      scene.background = new THREE.Color(tree.bgColor);
      content.add(buildRoom(tree.bgColor));

      const w = tree.treeWidth, h = tree.treeHeight;

      // ── 트리 ──
      const treeObj =
        (treeFile && isLoaded(treeFile) && cloneModel(treeFile, tree.treeColor, { scale: 1 })) ||
        (treeFile && !wasTried(treeFile) ? null : buildBasicTree(tree)); // KayKit 불러오는 중이면 잠깐 비워둠
      const surfaces: THREE.Object3D[] = [];
      let top = 3.6 * h;
      if (treeObj) {
        if (treeFile && isLoaded(treeFile)) treeObj.scale.set(KAY_SCALE * w, KAY_SCALE * h, KAY_SCALE * w);
        treeObj.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.userData.surface = true;
            surfaces.push(o);
          }
        });
        content.add(treeObj);
        content.updateMatrixWorld(true);
        top = new THREE.Box3().setFromObject(treeObj).max.y;
      }

      // 트리 겉면의 한 점 찾기: 바깥에서 가운데 쪽으로 광선을 쏴서 처음 닿는 곳
      const ray = new THREE.Raycaster();
      const surfacePoint = (y: number, angle: number, offset: number) => {
        const dir = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
        ray.set(new THREE.Vector3(Math.sin(angle) * 8, y, Math.cos(angle) * 8), dir);
        const hit = ray.intersectObjects(surfaces, false)[0];
        return hit ? hit.point.add(dir.multiplyScalar(-offset)) : null;
      };

      if (tree.showStar) {
        star = buildStar(tree.starColor, 1.3, 0.9);
        star.position.y = top + 0.15;
        content.add(star);
      }

      if (tree.lights && surfaces.length) {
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
        o.position.set(d.position[0] * w, d.position[1] * h, d.position[2] * w);
        o.rotation.y = Math.atan2(o.position.x, o.position.z);
        o.traverse((c) => (c.userData.decoId = d.id));
        content.add(o);
        pop(o, d.id);
      }

      // ── 편지 = 친구가 고른 KayKit 장식. 편지 id로 자리를 정해서 항상 같은 곳에 달려요 ──
      letters.forEach((l, i) => {
        const orn = createAsset(l.ornament, "#ffffff");
        if (!orn) return; // 모델 불러오는 중 → 다 불러오면 다시 그려짐
        const rnd = seeded(l.id);
        // 황금비 순서로 고르게 퍼뜨리기 (카메라가 보는 앞쪽 위주, 먼저 온 편지는 항상 같은 자리)
        const angle = (((i * 0.618034 + 0.31) % 1) - 0.5) * 2.6 + (rnd() - 0.5) * 0.15;
        const y = top * (0.2 + ((i * 0.381966 + 0.55) % 1) * 0.6);
        const p = surfacePoint(y, angle, ORNAMENT_SIZE * 0.45) ?? new THREE.Vector3(Math.sin(angle) * 1.2, y, Math.cos(angle) * 1.2);
        const holder = new THREE.Group(); // 흔들림/호버용 손잡이
        orn.position.y = -ORNAMENT_SIZE * 0.5;
        holder.add(orn);
        holder.position.copy(p);
        holder.rotation.y = angle;
        holder.scale.setScalar(1.35); // 편지 장식은 조금 크게
        holder.userData.phase = rnd() * 6;
        holder.userData.baseY = p.y;
        holder.userData.from = l.from;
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
        snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#ffffff", size: 0.06, transparent: true, opacity: 0.85 }));
        content.add(snow);
      }

      renderer.domElement.style.cursor = mode === "edit" ? "crosshair" : "grab";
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
      // 트리에 다는 장식은 트리(또는 바닥)에, 선물·가구는 바닥에만
      const onTree = (ASSETS[p.tool.type]?.category ?? "ornament") === "ornament";
      const hit = hits.find((x) => x.object.userData.floor || (onTree && x.object.userData.surface));
      if (!hit) return;
      const { treeWidth: w, treeHeight: h } = p.tree;
      const pt = hit.point.clone();
      if (hit.object.userData.floor) pt.y = 0.01;
      else if (hit.face) pt.add(hit.face.normal.clone().transformDirection(hit.object.matrixWorld).multiplyScalar(0.05));
      p.onPlace?.({
        id: Math.random().toString(36).slice(2, 10),
        type: p.tool.type,
        color: p.tool.color,
        scale: p.tool.scale,
        position: [+(pt.x / w).toFixed(3), +(pt.y / h).toFixed(3), +(pt.z / w).toFixed(3)],
      });
    };
    const setGhost = (p: Props) => {
      const t = p.mode === "edit" && p.tool && p.tool !== "erase" ? p.tool : null;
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
      if (!ghost || e.buttons || !p.tool || p.tool === "erase") {
        if (ghost) ghost.visible = false;
        return;
      }
      const onTree = (ASSETS[p.tool.type]?.category ?? "ornament") === "ornament";
      const hit = pick(e).find((x) => x.object.userData.floor || (onTree && x.object.userData.surface));
      ghost.visible = !!hit;
      if (hit) {
        ghost.position.copy(hit.point);
        if (hit.object.userData.floor) ghost.position.y = 0.01;
        ghost.rotation.y = Math.atan2(hit.point.x, hit.point.z);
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
    if (host.clientWidth < 600) camera.position.set(0, 3.4, 10.5); // 폰에서는 조금 멀리

    renderer.setAnimationLoop(() => {
      const t = clock.getElapsedTime();
      for (const b of bulbs) b.m.emissiveIntensity = 0.6 + Math.max(0, Math.sin(t * 3 + b.phase)) * 2;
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
      glow.intensity = THREE.MathUtils.lerp(glow.intensity, hovered ? 4 : 0, 0.2);
      if (hovered) {
        glow.position.copy(hovered.position).add(new THREE.Vector3(0, 0.1, 0).addScaledVector(hovered.position.clone().setY(0).normalize(), 0.4));
        const v = hovered.position.clone().add(new THREE.Vector3(0, 0.45, 0)).project(camera);
        label.textContent = `💌 From. ${hovered.userData.from}`;
        label.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * host.clientWidth}px, ${((1 - v.y) / 2) * host.clientHeight}px)`;
        label.style.opacity = "1";
      } else label.style.opacity = "0";
      if (star) star.rotation.y = t * 0.8;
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
      warm.intensity = 7 + Math.sin(t * 7) * 0.6 + Math.sin(t * 13) * 0.4; // 벽난로처럼 일렁임
      controls.update();
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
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
  }, [props.tree, props.letters, props.mode]);

  return <div ref={hostRef} className="scene" />;
}
