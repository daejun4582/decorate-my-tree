// 꾸미기 기본 세트 — 처음부터 하나하나 놓지 않아도 되게, 트리 밑이 이미 꾸며진 세트를 골라요
// 세트를 고른 뒤 트리 색만 바꾸고 바로 저장해도 돼요. 소품은 고르기/지우개로 얼마든지 바꿀 수 있어요.
// 자리(position)는 [x, 높이, z] 실제 자리예요 (z 가 클수록 화면 앞쪽, 트리 받침은 가운데 반지름 약 1.6)
import type { Decoration, TreeConfig } from "./types";

type Prop = [type: string, x: number, z: number, scale?: number, rotation?: number];

export type TreeSet = { id: string; emoji: string; name: string; patch: Partial<TreeConfig>; props: Prop[] };

export const TREE_SETS: TreeSet[] = [
  {
    // 눈사람 둘이 눈덩이 대포를 사이에 두고 눈싸움 중
    id: "snowfight", emoji: "⛄", name: "눈싸움 대작전",
    patch: { treeModel: "pastel_clay", pastelPalette: "snow", pastelBase: true, roomTheme: "snowglobe", treeHeight: 1, treeWidth: 1, lights: true, glow: 1, bulbs: "warm", snow: true },
    props: [
      ["snowman_b", -2.0, 1.3, 1, 0.7],
      ["snowman_a", 2.0, -1.3, 1, -0.9],
      ["snowball_cannon", -0.6, 1.9, 1.1, 0.9],
      ["snowball_pile", 0.6, 1.95, 0.9],
      ["snowball_pile", -2.9, 0.1, 0.8],
      ["snowball_pile", 1.1, -2.3, 0.8],
      ["lantern_decorated", -2.4, -1.4, 0.6],
    ],
  },
  {
    // 트리 밑이 선물로 가득한 산타의 창고 (통통한 딸기우유 트리 + 알록달록 전구)
    id: "presents", emoji: "🎁", name: "산타의 선물 창고",
    patch: { treeModel: "pastel_clay", pastelPalette: "strawberry", pastelBase: true, roomTheme: "pastelsky", treeHeight: 0.95, treeWidth: 1.15, lights: true, glow: 1.6, bulbs: "candy", snow: true },
    props: [
      ["present_a_red", -1.4, 1.6, 1.05, 0.4],
      ["present_c_white", -0.45, 2.1, 0.95],
      ["present_d_yellow", 0.55, 2.05, 1, -0.3],
      ["present_b_red", 1.45, 1.5, 0.9, -0.6],
      ["present_e_white", -2.15, 0.8, 0.9, 0.7],
      ["present_f_yellow", 2.1, 0.4, 0.85, -0.8],
      ["present_a_blue", 0.05, 1.6, 0.65],
      ["present_c_red", -0.95, 2.35, 0.6, -0.2],
      ["present_b_white", 0.95, 2.3, 0.6, 0.3],
      ["present_e_red", -2.4, -0.6, 0.8, 0.9],
      ["present_d_white", 2.3, -0.9, 0.8, -0.9],
    ],
  },
  {
    // 기찻길 위를 달리는 선물 기차 (늘씬한 민트 트리)
    id: "train", emoji: "🚂", name: "선물 기차 여행",
    patch: { treeModel: "pastel_clay", pastelPalette: "mint", pastelBase: true, roomTheme: "snowglobe", treeHeight: 1.15, treeWidth: 0.9, lights: true, glow: 1, bulbs: "warm", snow: true },
    props: [
      ["tracks_straight", -2.0, 1.95, 1, 1.5708],
      ["tracks_straight", -1.0, 1.95, 1, 1.5708],
      ["tracks_straight", 0, 1.95, 1, 1.5708],
      ["tracks_straight", 1.0, 1.95, 1, 1.5708],
      ["tracks_straight", 2.0, 1.95, 1, 1.5708],
      ["train_locomotive", -1.05, 1.95],
      ["train_tender_coal", -0.35, 1.95],
      ["train_tender_presents_b", 0.33, 1.95],
      ["train_wagon", 1.0, 1.95],
      ["lantern", -2.6, 0.9, 0.6],
      ["lantern", 2.6, 0.9, 0.6],
      ["present_b_green", 1.9, -0.9, 0.8, -0.5],
    ],
  },
  {
    // 거실에서 열리는 크리스마스 파티 (받침 대신 둥근 러그, 의자, 쿠키와 코코아)
    id: "party", emoji: "🛋️", name: "거실 홈파티",
    patch: { treeModel: "pastel_clay", pastelPalette: "peach", pastelBase: false, roomTheme: "night", treeHeight: 1, treeWidth: 1, lights: true, glow: 1, bulbs: "warm", snow: false },
    props: [
      ["carpet_round_large", 0, 0.2, 1.2],
      ["chair_large_red", -2.3, 1.6, 0.9, 0.7],
      ["footstool_red", -1.2, 2.0, 0.8, 0.3],
      ["plate_decorated_a", -0.3, 2.1, 0.8],
      ["hot_chocolate_decorated", 0.6, 2.0, 0.9],
      ["milk", 1.2, 1.7],
      ["present_c_red", 1.6, 1.5, 0.85, -0.4],
      ["present_d_white", 2.3, 0.4, 0.8, -0.8],
    ],
  },
  {
    // 과자집이 모여 있는 달콤한 마을 (마카롱 트리)
    id: "cookie", emoji: "🍪", name: "달콤 과자 마을",
    patch: { treeModel: "pastel_clay", pastelPalette: "macaron", pastelBase: true, roomTheme: "pastelsky", treeHeight: 1, treeWidth: 1, lights: true, glow: 1.6, bulbs: "candy", snow: true },
    props: [
      ["gingerbread_house_decorated", -2.5, -0.1, 1, 0.9],
      ["gingerbread_house", -2.9, 1.4, 0.8, 0.6],
      ["plate_decorated_b", -0.9, 1.9, 1, 0.2],
      ["plate_decorated_a", 0.35, 2.0, 0.9, -0.2],
      ["hot_chocolate_decorated", -1.6, 1.6, 1, 0.5],
      ["milk", 1.2, 1.7],
      ["lantern_decorated", 2.3, -2.1, 0.6],
    ],
  },
];

/** 세트를 트리에 입혀요 (트리 이름은 그대로, 소품은 세트 것으로 바꿔요) */
export function applyTreeSet(tree: TreeConfig, set: TreeSet): TreeConfig {
  const stamp = Date.now().toString(36).slice(-4);
  const decorations: Decoration[] = set.props.map(([type, x, z, scale = 1, rotation], i) => ({
    id: `${set.id.slice(0, 6)}${stamp}${i}`,
    type, color: "#ffffff", scale,
    position: [x, 0.01, z],
    ...(rotation !== undefined ? { rotation } : {}),
    abs: true,
  }));
  return { ...tree, ...set.patch, showStar: true, decorations };
}

/** 이 트리가 지금 어느 세트 그대로인지 (소품 종류와 자리가 같으면) */
export function matchTreeSet(tree: TreeConfig): string | null {
  for (const s of TREE_SETS) {
    if (tree.decorations.length !== s.props.length) continue;
    if (s.props.every(([type, x, z], i) => { const d = tree.decorations[i]; return d.type === type && Math.abs(d.position[0] - x) < 0.01 && Math.abs(d.position[2] - z) < 0.01; })) return s.id;
  }
  return null;
}
