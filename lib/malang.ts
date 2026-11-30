// 말랑 친구들 목록 (그림: public/malang/{친구}_{꾸미기}.webp)
// 같은 친구의 꾸미기 4장은 눈 위치를 기준으로 미리 맞춰 둬서, 바꿔 끼워도 제자리에 있어요

export const MALANG_FRIENDS = [
  { id: "mochi", name: "말랑산타" },
  { id: "ginger", name: "진저쿠키" },
  { id: "tree", name: "트리젤리" },
  { id: "ornament", name: "방울이" },
  { id: "star", name: "별젤리" },
  { id: "cocoa", name: "코코아" },
] as const;

export const MALANG_ACCS = [
  { id: "plain", name: "없음" },
  { id: "hat", name: "🎅 산타 모자" },
  { id: "scarf", name: "🧣 목도리" },
  { id: "antlers", name: "🦌 루돌프 뿔" },
] as const;

export type MalangFriend = (typeof MALANG_FRIENDS)[number]["id"];
export type MalangAcc = (typeof MALANG_ACCS)[number]["id"];

/** 그림에서 몸 바닥이 있는 높이 (0 = 위, 1 = 아래) */
export const MALANG_BOTTOM: Record<MalangFriend, number> = {
  mochi: 0.8748, ginger: 0.9697, tree: 0.9303, ornament: 0.906, star: 0.9253, cocoa: 0.8786,
};

export const isMalangFriend = (v: unknown): v is MalangFriend => MALANG_FRIENDS.some((f) => f.id === v);
export const isMalangAcc = (v: unknown): v is MalangAcc => MALANG_ACCS.some((a) => a.id === v);
export const malangArt = (friend: MalangFriend, acc: MalangAcc) => `/malang/${friend}_${acc}.webp`;
export const malangName = (friend: MalangFriend) => MALANG_FRIENDS.find((f) => f.id === friend)?.name ?? "말랑이";
