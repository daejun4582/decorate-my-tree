// ✨ 빛 번짐: 전구와 별처럼 아주 밝은 곳만 뽀얗게 번지게 해요
// ─────────────────────────────────────────────────────────────
// 화면은 평소처럼 그린 다음, 작은 크기로 한 번 더 그려서 밝은 곳만 흐리게 만든 그림을 위에 얹어요.
// → 꺼도 트리 색은 그대로예요. 느린 기기에서는 스스로 꺼져요.
// 점(눈·별)과 스프라이트(달·빛 그림)는 LIGHTLESS 층에 두면 번짐 계산에서 빠져요.
// ─────────────────────────────────────────────────────────────
import * as THREE from "three";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

export const LIGHTLESS = 1;
const SCALE = 0.4; // 번짐용 그림 크기 (화면의 0.4배면 충분히 부드러워요)
const SLOW_MS = 27; // 한 장 그리는 간격이 평균 이보다 길면 꺼요 (약 37fps)
let tooSlow = false; // 한 번 느리면 이 방문 동안은 꺼 둬요

export function createBloom(renderer: THREE.WebGLRenderer, strength = 0.55, radius = 0.45) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const pass = new UnrealBloomPass(new THREE.Vector2(1, 1), strength, radius, 1);
  const mix = new THREE.ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: "uniform sampler2D map; varying vec2 v; void main(){ vec3 c = max(texture2D(map, v).rgb - .012, 0.); gl_FragColor = vec4(1. - exp(-c * vec3(1.7, 1.35, .95)), 1.); }",
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, // 밝은 곳이 하얗게 타지 않는 더하기
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new FullScreenQuad(mix), size = new THREE.Vector2();
  let last = 0, sum = 0, n = 0, warm = 0;

  return {
    get on() { return !tooSlow; },
    /** 평소처럼 그린 바로 다음에 불러요 */
    render(scene: THREE.Scene, camera: THREE.Camera) {
      if (tooSlow) return;
      renderer.getDrawingBufferSize(size).multiplyScalar(SCALE).floor().max(new THREE.Vector2(2, 2));
      if (rt.width !== size.x || rt.height !== size.y) { rt.setSize(size.x, size.y); pass.setSize(size.x, size.y); }
      const { autoClear } = renderer, shadow = renderer.shadowMap.autoUpdate, mask = camera.layers.mask;
      renderer.shadowMap.autoUpdate = false; // 그림자는 방금 그린 걸 다시 써요
      camera.layers.set(0);
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, camera);
      camera.layers.mask = mask;
      pass.render(renderer, rt, rt, 0, false);
      mix.uniforms.map.value = pass.renderTargetsHorizontal[0].texture;
      renderer.setRenderTarget(null);
      renderer.autoClear = false;
      quad.render(renderer);
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = shadow;
    },
    setStrength(k: number) { pass.strength = strength * k; },
    /** 화면이 부드러운지 재다가, 버벅이면 꺼요 */
    watch(now: number) {
      const dt = now - last;
      last = now;
      if (tooSlow || dt > 250 || ++warm < 90) return; // 처음 그릴 때와 다른 탭에 다녀온 때는 빼요
      sum += dt;
      if (++n < 60) return;
      if (sum / n > SLOW_MS) tooSlow = true;
      sum = n = 0;
    },
    dispose() { rt.dispose(); pass.dispose(); quad.dispose(); mix.dispose(); },
  };
}
