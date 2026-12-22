// 가입 전에 꾸민 트리 (이 기기에만 있어요). 가입하고 꾸미기 화면으로 돌아오면 그대로 저장해요 (app/edit/page.tsx)
// 카카오 로그인에 다녀와도 같은 브라우저라 남아 있어요. 일주일이 지나면 버려요
import { sanitizeTree, type TreeConfig } from "./types";

const KEY = "treeDraft:guest";
const KEEP = 7 * 864e5;

export function readGuestTree(): TreeConfig | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!d || typeof d.t !== "number" || Date.now() - d.t > KEEP || !Array.isArray(d.tree?.decorations)) return null;
    return sanitizeTree(d.tree);
  } catch { return null; }
}

export function writeGuestTree(tree: TreeConfig) {
  try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), tree })); } catch { /* 저장이 막힌 브라우저 */ }
}

export function clearGuestTree() {
  try { localStorage.removeItem(KEY); } catch { /* 괜찮아요 */ }
}

/** 가입 전에 꾸미다 온 사람인지 (가입 화면에서 '꾸민 트리 그대로 저장돼요'라고 이어 줘요) */
export const hasGuestTree = () => !!readGuestTree();
