// 말랑 비서와 화면들이 주고받는 작은 게시판
// - 트리 화면이 "지금 누구 트리, 편지 몇 통" 같은 정보를 올려 두면 비서가 그걸 보고 말해요
// - 공유·편지 쓰기처럼 미션이 바뀔 만한 일이 생기면 refresh() 로 알려요
import { useSyncExternalStore } from "react";

export type MalangTreeInfo = {
  ownerNickname: string;
  isOwner: boolean;
  letterCount: number;
  canRead: boolean;
  dday: number;
  onWrite?: () => void;
  onShare?: () => void;
};

let tree: MalangTreeInfo | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const malangBus = {
  setTree(info: MalangTreeInfo | null) { tree = info; emit(); },
  /** 미션 진행이 바뀌었을 수 있어요 (공유, 편지 쓰기, ⭐ 저장 등) */
  refresh() { window.dispatchEvent(new Event("malang:refresh")); },
  /** 말랑이에게 한마디 시키기 */
  say(text: string) { window.dispatchEvent(new CustomEvent("malang:say", { detail: text })); },
};

export function useMalangTree() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => tree,
    () => null,
  );
}
