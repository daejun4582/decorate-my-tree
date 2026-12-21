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

// ── 미션: 서비스를 쓰는 행동을 하면 친구·꾸미기가 열려요 ──
// 말랑이가 그때그때 '다음 할 일'로 하나씩 알려 주고(components/MalangDock.tsx), 전체는 🏆 미션 도감에서 봐요(components/MissionBook.tsx)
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
  replied: number; // 답장해 준 편지 수
};

export type MalangReward = { kind: "friend"; id: MalangFriend } | { kind: "acc"; id: MalangAcc } | { kind: "fx"; id: "hearts" };
export type MalangMission = {
  id: string;
  title: string; // 짧은 이름 (잠긴 친구 설명에 써요)
  hint: string; // 말랑이가 다음 할 일을 알려 주는 말
  todo: string; // 그 말풍선에 달리는 버튼
  metric: keyof MalangMetrics;
  goal: number;
  rewards: MalangReward[]; // 한 미션에 여러 개를 줄 수 있어요 (없으면 [])
  bonus?: boolean; // 덤 미션: 할 수 있을 때만 나오고, 전체 개수엔 안 세요 (답장은 기다리는 친구가 있어야 할 수 있어서)
};

const F = (id: MalangFriend): MalangReward => ({ kind: "friend", id });
const A = (id: MalangAcc): MalangReward => ({ kind: "acc", id });

/** 처음부터 열려 있는 것 — 말랑산타는 🎅 산타 모자를 쓰고 등장해요 */
export const BASE_FRIENDS: MalangFriend[] = ["mochi"];
export const BASE_ACCS: MalangAcc[] = ["plain", "hat"];
export const DEFAULT_ACC: MalangAcc = "hat";

// 쉽고 금방 끝나게: 가입 → 트리 → 공유(제일 크게!) → 편지 쓰기 → 편지 받기
export const MALANG_MISSIONS: MalangMission[] = [
  { id: "signup", title: "가입하기", hint: "가입하면 저를 데려갈 수 있어요!", todo: "🎄 가입하기", metric: "signup", goal: 1, rewards: [F("mochi"), A("hat")] },
  { id: "tree", title: "내 트리 만들기", hint: "내 트리를 만들어 볼까요? 다 만들면 진저쿠키가 놀러 와요!", todo: "🎨 트리 꾸미기", metric: "tree", goal: 1, rewards: [F("ginger")] },
  { id: "share", title: "내 트리 링크 공유하기", hint: "이제 친구들에게 트리 링크를 보내요! 보내면 말랑 친구 3명이 한꺼번에 놀러 와요", todo: "🔗 링크 보내기", metric: "shared", goal: 1, rewards: [F("star"), F("cocoa"), F("ornament"), A("scarf")] },
  { id: "write1", title: "친구 트리에 편지 1통 쓰기", hint: "이번엔 친구 트리에 편지를 써 볼까요? 트리젤리랑 루돌프 뿔을 줄게요!", todo: "💌 친구 찾아가기", metric: "wrote", goal: 1, rewards: [F("tree"), A("antlers")] },
  { id: "receive1", title: "첫 편지 받기", hint: "이제 편지를 기다려요. 링크를 더 보내면 더 많이 와요 💌", todo: "🔗 링크 더 보내기", metric: "received", goal: 1, rewards: [] },
  { id: "reply1", title: "편지에 답장하기", hint: "편지를 써 준 친구에게 답장해 볼까요? 저를 만질 때 하트가 퐁퐁 나오게 해 줄게요!", todo: "💌 답장 쓰기", metric: "replied", goal: 1, rewards: [{ kind: "fx", id: "hearts" }], bonus: true },
];

/** 꼭 하는 미션 (덤 빼고) */
export const MAIN_MISSIONS = MALANG_MISSIONS.filter((m) => !m.bonus);

export const EMPTY_METRICS: MalangMetrics = { signup: 0, tree: 0, shared: 0, wrote: 0, received: 0, saved: 0, invited: 0, squish: 0, replied: 0 };

export const missionDone = (m: MalangMission, x: MalangMetrics) => x[m.metric] >= m.goal;

/** 지금 열린 친구·꾸미기 (말랑산타·없음·산타 모자는 언제나 열려 있어요 — 로그인 전엔 만지기만) */
export function malangUnlocked(x: MalangMetrics): { friends: Set<MalangFriend>; accs: Set<MalangAcc> } {
  const friends = new Set<MalangFriend>(BASE_FRIENDS), accs = new Set<MalangAcc>(BASE_ACCS);
  for (const m of MALANG_MISSIONS) if (missionDone(m, x))
    for (const r of m.rewards) { if (r.kind === "friend") friends.add(r.id); else if (r.kind === "acc") accs.add(r.id); }
  return { friends, accs };
}

/** 아직 안 끝난 다음 미션 */
export const nextMission = (x: MalangMetrics) => MAIN_MISSIONS.find((m) => !missionDone(m, x)) ?? null;
export const rewardName = (r: MalangReward) =>
  r.kind === "friend" ? malangName(r.id) : r.kind === "fx" ? "💗 하트 퐁퐁" : (MALANG_ACCS.find((a) => a.id === r.id)?.name ?? "");
/** 이 친구·꾸미기를 주는 미션 */
export const missionFor = (kind: MalangReward["kind"], id: string) =>
  MALANG_MISSIONS.find((m) => m.rewards.some((r) => r.kind === kind && r.id === id));
