// 최근에 본 트리 — 이 브라우저에만 저장돼요 (로그인 안 해도 친구 찾기에 떠요)
export type RecentTree = { username: string; nickname: string; at: number };
const KEY = "recentTrees";

export function readRecent(): RecentTree[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.username === "string").slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function pushRecent(t: { username: string; nickname: string }) {
  try {
    const list = [{ ...t, at: Date.now() }, ...readRecent().filter((x) => x.username !== t.username)].slice(0, 20);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* 저장이 막힌 브라우저면 그냥 넘어가요 */
  }
}
