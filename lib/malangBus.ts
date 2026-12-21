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

/** 편지를 달았어요(누구에게) / 내 트리 링크를 보냈어요 */
export type MalangDid = { kind: "wrote"; to: string } | { kind: "shared" };

let tree: MalangTreeInfo | null = null;
let shared: boolean | null = null; // 내 링크를 보낸 적이 있는지 (null = 아직 몰라요)
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const malangBus = {
  setTree(info: MalangTreeInfo | null) { tree = info; emit(); },
  /** 비서가 불러온 '링크를 보냈는지' → 내 트리 화면이 미션 줄을 보여 줄지 정해요 */
  setShared(v: boolean | null) { if (shared !== v) { shared = v; emit(); } },
  /** 미션 진행이 바뀌었을 수 있어요 (공유, 편지 쓰기, ⭐ 저장 등) */
  refresh() { window.dispatchEvent(new Event("malang:refresh")); },
  /** 방금 한 일을 알려 주기 → 말랑이가 받은 선물과 다음 할 일을 말해 줘요 */
  did(what: MalangDid) { window.dispatchEvent(new CustomEvent("malang:did", { detail: what })); },
  /** 말랑이에게 한마디 시키기 */
  say(text: string) { window.dispatchEvent(new CustomEvent("malang:say", { detail: text })); },
};

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useMalangShared = () => useSyncExternalStore(subscribe, () => shared, () => null);

export function useMalangTree() {
  return useSyncExternalStore(
    subscribe,
    () => tree,
    () => null,
  );
}
