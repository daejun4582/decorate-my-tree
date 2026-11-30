"use client";
// 말랑산타 집사 — 화면 오른쪽 아래에 늘 있으면서 인사하고, 안내하고, 만지면 말랑하게 반응해요
// (트리 3D 장면과 따로, 작은 자기 캔버스를 써요 → 화면을 돌려도 같은 자리)
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createMalangSanta, santaSound, type MalangSanta } from "@/lib/malangSanta";

type Props = {
  ownerNickname: string;
  isOwner: boolean;
  letterCount: number;
  canRead: boolean;
  dday: number;
  onWrite?: () => void; // 방문자: 편지 쓰기
  onShare?: () => void; // 주인: 링크 보내기
};

type Bubble = { text: string; action?: { label: string; run: () => void } } | null;

export default function SantaCompanion(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const santaRef = useRef<MalangSanta | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [bubble, setBubble] = useState<Bubble>(null);
  const [muted, setMuted] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevCount = useRef<number | null>(null);

  const show = (b: Bubble, sec = 6) => {
    setBubble(b);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (b) hideTimer.current = setTimeout(() => setBubble(null), sec * 1000);
  };

  // 집사의 말 (상황에 맞게)
  const tips = () => {
    const p = propsRef.current;
    const list = p.isOwner
      ? [
          "트리를 드래그하면 빙글 돌려볼 수 있어요",
          p.canRead ? "편지 장식을 눌러서 읽어봐요!" : `편지는 크리스마스에 열 수 있어요 (D-${p.dday})`,
          "🎨 꾸미기에서 트리 색을 바꿔봐요",
          "저를 잡아당겨 보세요! 말랑해요~",
        ]
      : [
          "장식에 마우스를 올리면 누가 썼는지 보여요",
          "편지는 트리 주인만 크리스마스에 읽을 수 있어요",
          "⭐ 를 누르면 친구 목록에 저장돼요",
          "저를 잡아당겨 보세요! 말랑해요~",
          "메리 크리스마스! 🎄",
        ];
    return list[Math.floor(Math.random() * list.length)];
  };

  const greet = () => {
    const p = propsRef.current;
    if (p.isOwner) {
      if (p.letterCount > 0)
        show({ text: p.canRead ? `편지 ${p.letterCount}통이 와 있어요! 눌러서 읽어봐요 💌` : `편지 ${p.letterCount}통이 도착했어요! 크리스마스(D-${p.dday})에 열어봐요` }, 7);
      else show({ text: "아직 편지가 없어요. 친구들에게 링크를 보내볼까요?", action: p.onShare && { label: "🔗 링크 보내기", run: p.onShare } }, 8);
    } else {
      show({ text: `${p.ownerNickname}의 트리에 온 걸 환영해요! 🎄`, action: p.onWrite && { label: "💌 편지 쓰기", run: p.onWrite } }, 8);
    }
  };

  useEffect(() => setMuted(santaSound.muted), []);

  // 3D 캐릭터
  useEffect(() => {
    const host = hostRef.current!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.9; // 광택이 반짝이게
    scene.add(new THREE.HemisphereLight("#ffffff", "#c9c2d6", 0.6));
    const key = new THREE.DirectionalLight("#fff6ee", 1.6);
    key.position.set(2, 3, 4);
    scene.add(key);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    camera.position.set(0, 1.0, 4.3);
    camera.lookAt(0, 0.88, 0);

    const santa = createMalangSanta(reduce);
    santa.group.rotation.y = -0.25;
    scene.add(santa.group);
    santaRef.current = santa;

    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // ── 만지기: 탭 / 아무 방향으로 잡아당기기 / 오래 누르기 ──
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const plane = new THREE.Plane();
    const startWorld = new THREE.Vector3();
    let drag: { x: number; y: number; moved: boolean; id: number } | null = null;
    const setRay = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
    };
    const onDown = (e: PointerEvent) => {
      setRay(e);
      const hit = ray.intersectObjects(santa.grabTargets, false)[0] ?? ray.intersectObject(santa.hitTarget, false)[0];
      if (!hit) return;
      e.preventDefault();
      drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
      try { renderer.domElement.setPointerCapture(e.pointerId); } catch { /* 캡처가 안 되는 환경이어도 계속 */ }
      startWorld.copy(hit.point);
      // 잡은 곳을 지나고 카메라를 바라보는 평면 위에서 끌어요
      plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), hit.point);
      santa.grab(santa.space.worldToLocal(hit.point.clone()));
      santa.pressStart();
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) {
        setRay(e);
        renderer.domElement.style.cursor = ray.intersectObject(santa.hitTarget, false).length ? "grab" : "default";
        return;
      }
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
      setRay(e);
      const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
      if (!p) return;
      // 월드에서 끈 만큼 → 캐릭터 좌표로
      const a = santa.space.worldToLocal(startWorld.clone());
      const b = santa.space.worldToLocal(p.clone());
      santa.pull(b.sub(a));
      renderer.domElement.style.cursor = "grabbing";
    };
    const onUp = () => {
      if (!drag) return;
      santa.pressEnd();
      santa.release();
      if (!drag.moved) {
        santa.tap();
        if (Math.random() < 0.6) show({ text: tips() }, 4.5);
      }
      try { renderer.domElement.releasePointerCapture(drag.id); } catch { /* 이미 풀림 */ }
      drag = null;
      renderer.domElement.style.cursor = "grab";
    };
    // 화면 어디서든 커서를 움직이면 눈이 따라봐요
    const onWindowMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height * 0.35;
      santa.lookAt((e.clientX - cx) / (window.innerWidth * 0.45), -(e.clientY - cy) / (window.innerHeight * 0.45));
    };
    const onWindowDown = () => santa.poke();
    window.addEventListener("pointermove", onWindowMove);
    window.addEventListener("pointerdown", onWindowDown);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointercancel", onUp);
    renderer.domElement.style.touchAction = "none";

    const clock = new THREE.Clock();
    let last = 0;
    renderer.setAnimationLoop(() => {
      const t = clock.getElapsedTime();
      santa.update(t - last, t);
      last = t;
      renderer.render(scene, camera);
    });

    const hello = setTimeout(greet, 900);
    return () => {
      clearTimeout(hello);
      window.removeEventListener("pointermove", onWindowMove);
      window.removeEventListener("pointerdown", onWindowDown);
      renderer.setAnimationLoop(null);
      ro.disconnect();
      pmrem.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      santaRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 새 편지가 오면 깡총!
  useEffect(() => {
    if (prevCount.current !== null && props.letterCount > prevCount.current) {
      santaRef.current?.hop();
      show({ text: "편지 왔어요! 💌" }, 4);
    }
    prevCount.current = props.letterCount;
  }, [props.letterCount]);

  // 캐릭터 대사(탭·당기기)는 캐릭터 안의 짧은 말, 위 말풍선은 집사 안내
  const [santaLine, setSantaLine] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => setSantaLine(santaRef.current?.line() ?? null), 120);
    return () => clearInterval(id);
  }, []);
  const text = santaLine ?? bubble?.text ?? null;

  return (
    <div className="santa-companion">
      {text && (
        <div className="santa-say" role="status">
          <span>{text}</span>
          {!santaLine && bubble?.action && (
            <button className="btn small" onClick={() => { bubble.action!.run(); setBubble(null); }}>{bubble.action.label}</button>
          )}
        </div>
      )}
      <div ref={hostRef} className="santa-canvas" aria-label="말랑산타 (눌러보거나 잡아당겨 보세요)" />
      <button
        className="santa-sound"
        onClick={() => { santaSound.setMuted(!muted); setMuted(!muted); }}
        aria-label={muted ? "말랑산타 소리 켜기" : "말랑산타 소리 끄기"}
        title={muted ? "소리 켜기" : "소리 끄기"}
      >
        {muted ? "🔇" : "🔊"}
      </button>
    </div>
  );
}
