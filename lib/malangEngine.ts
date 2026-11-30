// 말랑 엔진: 그림 한 장을 18×18 격자로 쪼개 꼭짓점마다 스프링을 달고, WebGL로 휘어지게 그려요
// - 꾹 누르기: 오래 누를수록 납작하게 퍼지고 누른 곳이 오목해져요
// - 쭉 늘리기: 잡은 곳 주변이 고무줄처럼 따라와요 (위로 갈수록 더 물러서 흐물흐물)
// - 옆으로 밀기: 몸 전체가 미끄러졌다가 스르르 돌아와요 (위로 뜨지는 않아요)
// - 놓기: 늘이거나 누른 만큼 '툭' 내려앉으며 젤리처럼 출렁여요
import { malangSound } from "./malangSound";

type Node = { u: number; v: number; x: number; y: number; vx: number; vy: number };
type Touch = { u: number; v: number; sx: number; sy: number; dx: number; dy: number; lx: number; ly: number; time: number };

export type MalangEngine = {
  setArt(url: string, bottomV: number, keepMotion?: boolean): Promise<void>;
  /** 반가워서 출렁 (새 편지가 왔을 때 등) */
  bounce(amount?: number): void;
  destroy(): void;
};

export type MalangOptions = {
  /** 놓았을 때. moved = 끌었는지 (안 끌었으면 '톡' 누른 것) */
  onRelease?: (moved: boolean) => void;
  /** 그림 안에서 캐릭터가 차지하는 너비 비율 */
  fill?: number;
  /** 말랑함·탄성 (0~1) */
  soft?: number;
  elastic?: number;
};

const N = 18;
const VERT = "attribute vec2 p;attribute vec2 t;uniform vec2 r;varying vec2 vt;void main(){vt=t;gl_Position=vec4(p.x/r.x*2.0-1.0,1.0-p.y/r.y*2.0,0,1);}";
const FRAG = "precision mediump float;uniform sampler2D s;varying vec2 vt;void main(){gl_FragColor=texture2D(s,vt);}";

export function createMalangEngine(host: HTMLElement, opts: MalangOptions = {}): MalangEngine {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const soft = opts.soft ?? 0.92, elastic = opts.elastic ?? 0.78, fill = opts.fill ?? 0.72;

  // 바닥 그림자(2D) 위에 캐릭터(WebGL)
  const shadowCv = document.createElement("canvas"), cv = document.createElement("canvas");
  for (const c of [shadowCv, cv]) { c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block"; host.appendChild(c); }
  cv.style.touchAction = "none";
  const sctx = shadowCv.getContext("2d")!;

  let W = 0, H = 0, dpr = 1, S = 100, T = 100, cx = 0, baseY = 0, floorY = 0;
  let TW = 1, TH = 1, bottomV = 0.9, alpha: Uint8ClampedArray | null = null, ready = false, dead = false;
  const nodes: Node[] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) nodes.push({ u: i / N, v: j / N, x: 0, y: 0, vx: 0, vy: 0 });
  const body = { x: 0, vx: 0 };
  const touches = new Map<number, Touch>();
  let impact = 0, rub = 0;

  // ── WebGL ──
  const glOpts = { alpha: true, premultipliedAlpha: true, antialias: true };
  const gl = (cv.getContext("webgl2", glOpts) || cv.getContext("webgl", glOpts)) as WebGLRenderingContext | null;
  const isGL2 = !!gl && typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
  let tex: WebGLTexture | null = null, posBuf: WebGLBuffer | null = null, uRes: WebGLUniformLocation | null = null, idxCount = 0;
  const pos = new Float32Array(nodes.length * 2);
  if (gl) {
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    uRes = gl.getUniformLocation(prog, "r");
    const uv = new Float32Array(nodes.length * 2);
    nodes.forEach((n, k) => { uv[k * 2] = n.u; uv[k * 2 + 1] = n.v; });
    const uvBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    const tLoc = gl.getAttribLocation(prog, "t"); gl.enableVertexAttribArray(tLoc); gl.vertexAttribPointer(tLoc, 2, gl.FLOAT, false, 0, 0);
    posBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    const pLoc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(pLoc); gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 0, 0);
    const idx: number[] = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    idxCount = idx.length;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  // WebGL이 없으면 2D로 삼각형마다 잘라 붙여요
  const ctx2d = gl ? null : cv.getContext("2d");
  let artImg: HTMLImageElement | null = null;

  function layout() {
    const r = cv.getBoundingClientRect();
    W = r.width || host.clientWidth; H = r.height || host.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    for (const c of [shadowCv, cv]) { c.width = Math.max(1, Math.round(W * dpr)); c.height = Math.max(1, Math.round(H * dpr)); }
    S = Math.min(W * fill, H * 0.8 * (TW / TH)); T = S * (TH / TW);
    floorY = H * 0.94; cx = W / 2; baseY = floorY - T * bottomV;
    gl?.viewport(0, 0, cv.width, cv.height);
  }
  const ro = new ResizeObserver(layout); ro.observe(cv);

  async function setArt(url: string, bv: number, keepMotion = false) {
    const im = new Image(); im.decoding = "async"; im.src = url;
    await im.decode();
    if (dead) return;
    const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(im, 0, 0);
    alpha = g.getImageData(0, 0, c.width, c.height).data;
    TW = c.width; TH = c.height; bottomV = bv; artImg = im;
    if (gl) {
      if (!tex) tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      if (isGL2) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, isGL2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    if (keepMotion) impact = Math.max(impact, 0.06);
    else for (const n of nodes) Object.assign(n, { x: 0, y: 0, vx: 0, vy: 0 });
    layout(); ready = true;
  }

  // ── 만지기 ──
  const local = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const material = (p: { x: number; y: number }) => ({ u: (p.x - cx - body.x) / S + 0.5, v: (p.y - baseY) / T });
  function opaque(uv: { u: number; v: number }) {
    if (!alpha) return false;
    for (const [du, dv] of [[0, 0], [0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04]]) {
      const x = Math.round((uv.u + du) * (TW - 1)), y = Math.round((uv.v + dv) * (TH - 1));
      if (x >= 0 && y >= 0 && x < TW && y < TH && alpha[(y * TW + x) * 4 + 3] > 40) return true;
    }
    return false;
  }
  const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* 없음 */ } };
  const onDown = (e: PointerEvent) => {
    const p = local(e), uv = material(p);
    if (!opaque(uv)) return;
    e.preventDefault(); e.stopPropagation();
    try { cv.setPointerCapture(e.pointerId); } catch { /* 캡처가 안 돼도 계속 */ }
    touches.set(e.pointerId, { u: uv.u, v: uv.v, sx: p.x, sy: p.y, dx: 0, dy: 0, lx: p.x, ly: p.y, time: performance.now() });
    malangSound.press(); buzz(10);
  };
  const onMove = (e: PointerEvent) => {
    const q = touches.get(e.pointerId);
    if (!q) { cv.style.cursor = opaque(material(local(e))) ? "grab" : "default"; return; }
    const p = local(e), step = Math.hypot(p.x - q.lx, p.y - q.ly);
    q.dx = p.x - q.sx; q.dy = p.y - q.sy; q.lx = p.x; q.ly = p.y;
    if (Math.hypot(q.dx, q.dy) < 40 && step > 2) rub = Math.min(1, rub + step * 0.015); // 문지르면 부르르
    if (step > 2) malangSound.squish(Math.min(1, Math.hypot(q.dx, q.dy) / 120));
    cv.style.cursor = "grabbing";
  };
  const onUp = (e: PointerEvent) => {
    const q = touches.get(e.pointerId); if (!q) return;
    touches.delete(e.pointerId);
    const held = Math.min(1, (performance.now() - q.time) / 650), dist = Math.hypot(q.dx, q.dy), pulled = Math.min(1, dist / 120);
    impact = Math.max(impact, 0.03 + 0.07 * Math.max(pulled, held * 0.6));
    malangSound.release(pulled); buzz([6, 20, 10]);
    cv.style.cursor = "grab";
    opts.onRelease?.(dist > 6);
  };
  cv.addEventListener("pointerdown", onDown);
  cv.addEventListener("pointermove", onMove);
  cv.addEventListener("pointerup", onUp);
  cv.addEventListener("pointercancel", onUp);

  // ── 물리 (1 = 1/60초) ──
  function simulate(rate: number, now: number) {
    const list = [...touches.values()];
    let tx = 0;
    if (list.length) { for (const p of list) tx += p.dx * 0.28; tx = Math.max(-W * 0.2, Math.min(W * 0.2, tx / list.length)); }
    body.vx += (tx - body.x) * (list.length ? 0.08 : 0.03) * rate;
    body.vx *= Math.pow(list.length ? 0.74 : 0.88, rate);
    body.x += body.vx * rate;
    impact *= Math.pow(0.9, rate); rub *= Math.pow(0.9, rate);
    const k0 = 0.065 + (1 - soft) * 0.14;
    const damp = calm ? 0.65 : Math.min(0.93, 0.8 + elastic * 0.12);
    for (const n of nodes) {
      let ox = (n.u - 0.5) * S * impact, oy = (bottomV + 0.03 - n.v) * T * impact;
      const tr = rub * (calm ? 1 : 3.5) * Math.sin(now * 0.06 + n.v * 8);
      ox += tr; oy += tr * 0.4;
      for (const p of list) {
        const du = n.u - p.u, dv = n.v - p.v, d2 = du * du + dv * dv;
        const near = Math.exp(-d2 * 7);
        const held = Math.min(1, (now - p.time) / 650);
        const drag = Math.min(1, Math.hypot(p.dx, p.dy) / 30);
        const press = (0.05 + 0.12 * held) * (1 - drag * 0.75) * soft;
        const gain = 0.7 + soft * 0.6, ex = p.dx - tx, ey = p.dy;
        ox += (ex / (1 + Math.abs(ex) / (S * 0.9))) * near * gain;
        oy += (ey / (1 + Math.abs(ey) / (T * (ey < 0 ? 0.7 : 0.5)))) * 0.75 * near * gain;
        ox += (n.u - 0.5) * S * press;
        oy += (bottomV - n.v) * T * press + (p.v - n.v) * T * 0.15 * Math.exp(-d2 * 25) * held;
      }
      const k = k0 * (0.55 + 0.45 * n.v);
      n.vx += (ox - n.x) * k * rate; n.vy += (oy - n.y) * k * rate;
      n.vx *= Math.pow(damp, rate); n.vy *= Math.pow(damp, rate);
      n.x += n.vx * rate; n.y += n.vy * rate;
      if (!Number.isFinite(n.x) || Math.abs(n.x) > S * 2) Object.assign(n, { x: 0, y: 0, vx: 0, vy: 0 });
    }
  }
  const px = (n: Node) => cx + body.x + (n.u - 0.5) * S + n.x;
  const py = (n: Node) => Math.min(floorY + 2, baseY + n.v * T + n.y);

  function draw() {
    // 바닥 그림자
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, shadowCv.width, shadowCv.height);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.save(); sctx.translate(cx + body.x * 0.85, floorY); sctx.scale(1, 0.16);
    const gr = sctx.createRadialGradient(0, 0, 2, 0, 0, S * 0.4);
    gr.addColorStop(0, "rgba(10,10,30,.32)"); gr.addColorStop(1, "rgba(10,10,30,0)");
    sctx.fillStyle = gr; sctx.beginPath(); sctx.arc(0, 0, S * 0.4, 0, Math.PI * 2); sctx.fill(); sctx.restore();

    if (gl && tex) {
      nodes.forEach((n, k) => { pos[k * 2] = px(n); pos[k * 2 + 1] = py(n); });
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, W, H);
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
      gl.drawElements(gl.TRIANGLES, idxCount, gl.UNSIGNED_SHORT, 0);
      return;
    }
    if (!ctx2d || !artImg) return;
    ctx2d.setTransform(1, 0, 0, 1, 0, 0); ctx2d.clearRect(0, 0, cv.width, cv.height); ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tri = (a: Node, b: Node, c: Node) => {
      const A = { x: px(a), y: py(a) }, B = { x: px(b), y: py(b) }, C = { x: px(c), y: py(c) };
      const u0 = a.u * TW, v0 = a.v * TH, u1 = b.u * TW, v1 = b.v * TH, u2 = c.u * TW, v2 = c.v * TH;
      const den = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1); if (!den) return;
      const m0 = (A.x * (v1 - v2) + B.x * (v2 - v0) + C.x * (v0 - v1)) / den, m1 = (A.y * (v1 - v2) + B.y * (v2 - v0) + C.y * (v0 - v1)) / den;
      const m2 = (A.x * (u2 - u1) + B.x * (u0 - u2) + C.x * (u1 - u0)) / den, m3 = (A.y * (u2 - u1) + B.y * (u0 - u2) + C.y * (u1 - u0)) / den;
      const mx = (A.x + B.x + C.x) / 3, my = (A.y + B.y + C.y) / 3;
      ctx2d.save(); ctx2d.beginPath();
      [A, B, C].forEach((p, i) => { const x = p.x + (p.x - mx) * 0.02, y = p.y + (p.y - my) * 0.02; if (i) ctx2d.lineTo(x, y); else ctx2d.moveTo(x, y); });
      ctx2d.closePath(); ctx2d.clip();
      ctx2d.transform(m0, m1, m2, m3, A.x - m0 * u0 - m2 * v0, A.y - m1 * u0 - m3 * v0);
      ctx2d.drawImage(artImg!, 0, 0); ctx2d.restore();
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = nodes[j * (N + 1) + i], b = nodes[j * (N + 1) + i + 1], c = nodes[(j + 1) * (N + 1) + i], d = nodes[(j + 1) * (N + 1) + i + 1];
      tri(a, b, c); tri(b, d, c);
    }
  }

  let last = 0, raf = 0;
  const frame = (now: number) => {
    const dt = Math.min(33, now - (last || now - 16)); last = now;
    if (ready && W && !document.hidden) {
      const steps = Math.max(1, Math.round(dt / 8));
      for (let s = 0; s < steps; s++) simulate(dt / steps / (1000 / 60), now);
      draw();
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  layout();

  return {
    setArt,
    bounce(amount = 0.14) { impact = Math.max(impact, amount); },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf); ro.disconnect();
      cv.removeEventListener("pointerdown", onDown); cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("pointerup", onUp); cv.removeEventListener("pointercancel", onUp);
      if (gl) { if (tex) gl.deleteTexture(tex); (gl.getExtension("WEBGL_lose_context") as { loseContext(): void } | null)?.loseContext(); }
      shadowCv.remove(); cv.remove();
    },
  };
}
