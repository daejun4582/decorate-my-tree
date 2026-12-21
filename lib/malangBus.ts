// 말랑 비서와 화면들이 주고받는 작은 게시판
// - 트리 화면이 "지금 누구 트리, 편지 몇 통" 같은 정보를 올려 두면 비서가 그걸 보고 말해요
// - 공유·편지 쓰기처럼 미션이 바뀔 만한 일이 생기면 refresh() 로 알려요
import { useSyncExternalStore } from "react";
import type { MalangMetrics } from "./malang";

/** 답장으로 이어진 편지 (누가 썼는지, 어느 편지인지) */
export type ReplyAsk = { username: string; nickname: string; letterId: string };

export type MalangTreeInfo = {
  ownerNickname: string;
  isOwner: boolean;
  letterCount: number;
  canRead: boolean;
  dday: number;
  onWrite?: () => void;
  onShare?: () => void;
  onInbox?: () => void;
};

/** 편지를 달았어요(누구에게, 답장 받기를 골랐는지) / 내 트리 링크를 보냈어요 */
export type MalangDid = { kind: "wrote"; to: string; user: string; reply: boolean } | { kind: "shared" };

let tree: MalangTreeInfo | null = null;
type Mine = { user: string; metrics: MalangMetrics; replies: ReplyAsk[]; replied: ReplyAsk[]; maybe: ReplyAsk[] }; // replies = 내 답장을 기다리는 친구, replied = 답장한 편지, maybe = 이름이 같은 회원을 찾은 편지
let mine: Mine | null = null; // 내 미션 진행도 (null = 로그인 안 했거나 아직 몰라요)
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const malangBus = {
  getTree: () => tree,
  setTree(info: MalangTreeInfo | null) { tree = info; emit(); },
  /** 비서가 불러온 내 미션 진행도 → 내 트리 화면의 미션 줄과 미션 도감이 써요 */
  setMine(v: Mine | null) { if (JSON.stringify(mine) !== JSON.stringify(v)) { mine = v; emit(); } },
  /** 미션 진행이 바뀌었을 수 있어요 (공유, 편지 쓰기, ⭐ 저장 등) */
  refresh() { window.dispatchEvent(new Event("malang:refresh")); },
  /** 방금 한 일을 알려 주기 → 말랑이가 받은 선물과 다음 할 일을 말해 줘요 */
  did(what: MalangDid) { window.dispatchEvent(new CustomEvent("malang:did", { detail: what })); },
  /** 말랑이에게 한마디 시키기 */
  say(text: string) { window.dispatchEvent(new CustomEvent("malang:say", { detail: text })); },
};

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useMalangMine = () => useSyncExternalStore(subscribe, () => mine, () => null);
/** 내 링크를 보낸 적이 있는지 (null = 아직 몰라요) */
export const useMalangShared = () => { const m = useMalangMine(); return m && m.metrics.shared > 0; };

export function useMalangTree() {
  return useSyncExternalStore(
    subscribe,
    () => tree,
    () => null,
  );
}
