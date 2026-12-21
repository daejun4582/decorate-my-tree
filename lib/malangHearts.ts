// 💗 하트 퐁퐁 — 말랑이를 만지면 손끝에서 하트가 떠올라요 (답장 미션 선물, lib/malang.ts)
// 켜고 끄기는 ⚙️ 설정 → 꾸미기. 이 기기에만 저장돼요
const KEY = "malangHearts";
const COLORS = ["#ff7d96", "#ffb3c4", "#e2607a", "#ffd34d"];
let unlocked = false;
let at = { x: 0, y: 0 };
if (typeof window !== "undefined")
  for (const ev of ["pointerdown", "pointerup"] as const) window.addEventListener(ev, (e) => { at = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });

export const malangHearts = {
  get on() { try { return localStorage.getItem(KEY) !== "false"; } catch { return true; } },
  setOn(v: boolean) { try { localStorage.setItem(KEY, String(v)); } catch { /* 괜찮아요 */ } },
  /** 선물을 받았는지 (components/MalangDock.tsx 가 알려 줘요) */
  setUnlocked(v: boolean) { unlocked = v; },
  /** 방금 만진 자리에서 하트 몇 개 띄우기 */
  pop() {
    if (!unlocked || !malangHearts.on || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (let i = 0; i < 5; i++) {
      const h = document.createElement("i");
      h.className = "malang-heart"; h.textContent = "♥"; h.setAttribute("aria-hidden", "true");
      h.style.cssText = `left:${at.x}px;top:${at.y - 14}px;color:${COLORS[i % COLORS.length]};font-size:${16 + Math.random() * 14}px;--dx:${Math.round((i - 2) * 22 + Math.random() * 14 - 7)}px;--up:${Math.round(70 + Math.random() * 50)}px;animation-delay:${i * 45}ms`;
      h.onanimationend = () => h.remove();
      document.body.appendChild(h);
    }
  },
};
