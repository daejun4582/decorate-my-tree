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

// ── 미션: 서비스를 쓰는 행동을 하면 친구·꾸미기가 하나씩 열려요 ──
// 숫자나 순서를 바꾸고 싶으면 여기만 고치면 돼요 (서버·화면이 같이 씁니다)
export type MalangMetrics = {
  signup: number; // 로그인했으면 1
  tree: number; // 내 트리를 만들었으면 1
  shared: number; // 내 트리 링크를 공유해 봤으면 1
  wrote: number; // 편지를 써 준 친구 수 (같은 친구에게 여러 통은 1)
  received: number; // 받은 편지 수
  saved: number; // ⭐ 저장한 친구 수
  invited: number; // 내 링크로 가입한 사람 수
  squish: number; // 말랑한 횟수
};

export type MalangMission = {
  id: string;
  title: string; // 설정창에 보이는 미션
  hint: string; // 말랑이가 알려 주는 말
  metric: keyof MalangMetrics;
  goal: number;
  reward: { kind: "friend"; id: MalangFriend } | { kind: "acc"; id: MalangAcc };
};

export const MALANG_MISSIONS: MalangMission[] = [
  { id: "signup", title: "가입하기", hint: "가입하면 저를 데려갈 수 있어요!", metric: "signup", goal: 1, reward: { kind: "friend", id: "mochi" } },
  { id: "tree", title: "내 트리 만들기", hint: "내 트리를 만들면 진저쿠키가 놀러 와요!", metric: "tree", goal: 1, reward: { kind: "friend", id: "ginger" } },
  { id: "share", title: "내 트리 링크 공유하기", hint: "내 트리 링크를 공유하면 산타 모자를 줄게요!", metric: "shared", goal: 1, reward: { kind: "acc", id: "hat" } },
  { id: "write1", title: "친구 트리에 편지 1통 쓰기", hint: "친구 트리에 편지를 써 주면 트리젤리가 와요!", metric: "wrote", goal: 1, reward: { kind: "friend", id: "tree" } },
  { id: "receive1", title: "첫 편지 받기", hint: "첫 편지를 받으면 목도리를 둘러 줄게요!", metric: "received", goal: 1, reward: { kind: "acc", id: "scarf" } },
  { id: "save3", title: "친구 3명 ⭐ 저장하기", hint: "친구 트리 3개를 ⭐ 저장하면 방울이가 와요!", metric: "saved", goal: 3, reward: { kind: "friend", id: "ornament" } },
  { id: "invite1", title: "내 링크로 친구 1명 가입시키기", hint: "내 링크로 친구가 가입하면 루돌프 뿔을 줄게요!", metric: "invited", goal: 1, reward: { kind: "acc", id: "antlers" } },
  { id: "write3", title: "친구 3명에게 편지 쓰기", hint: "친구 3명에게 편지를 쓰면 별젤리가 와요!", metric: "wrote", goal: 3, reward: { kind: "friend", id: "star" } },
  { id: "squish100", title: "말랑이 100번 말랑하기", hint: "저를 100번 말랑하면 코코아가 놀러 와요!", metric: "squish", goal: 100, reward: { kind: "friend", id: "cocoa" } },
];

export const EMPTY_METRICS: MalangMetrics = { signup: 0, tree: 0, shared: 0, wrote: 0, received: 0, saved: 0, invited: 0, squish: 0 };

export const missionDone = (m: MalangMission, x: MalangMetrics) => x[m.metric] >= m.goal;

/** 지금 열린 친구·꾸미기 (말랑산타와 '없음'은 언제나 열려 있어요 — 로그인 전엔 만지기만) */
export function malangUnlocked(x: MalangMetrics): { friends: Set<MalangFriend>; accs: Set<MalangAcc> } {
  const friends = new Set<MalangFriend>(["mochi"]), accs = new Set<MalangAcc>(["plain"]);
  for (const m of MALANG_MISSIONS) if (missionDone(m, x)) {
    if (m.reward.kind === "friend") friends.add(m.reward.id); else accs.add(m.reward.id);
  }
  return { friends, accs };
}

/** 아직 안 끝난 다음 미션 */
export const nextMission = (x: MalangMetrics) => MALANG_MISSIONS.find((m) => !missionDone(m, x)) ?? null;
export const rewardName = (r: MalangMission["reward"]) =>
  r.kind === "friend" ? malangName(r.id) : (MALANG_ACCS.find((a) => a.id === r.id)?.name ?? "");
