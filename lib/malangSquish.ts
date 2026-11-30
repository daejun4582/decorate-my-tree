// 말랑한 횟수 모아서 보내기 ('말랑이 100번 말랑하기' 미션) — 매번 보내지 않고 조금씩 모아서
let pending = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const n = Math.min(60, pending);
  pending -= n;
  if (n <= 0) return;
  const r = await fetch("/api/malang", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ squish: n }) }).catch(() => null);
  if (r?.ok) window.dispatchEvent(new Event("malang:refresh"));
  if (pending > 0) timer = setTimeout(flush, 1500);
}

/** 한 번 말랑할 때마다 불러요. 로그인 안 했으면 서버가 그냥 무시해요 */
export function addSquish(loggedIn: boolean) {
  if (!loggedIn) return;
  pending++;
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, pending >= 10 ? 0 : 4000);
}
