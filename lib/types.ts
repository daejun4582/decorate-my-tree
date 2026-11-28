// 트리 / 편지 데이터 모양 (서버와 브라우저가 같이 씁니다)

export type Decoration = {
  id: string;
  type: string; // lib/assets.ts 의 ASSETS 키
  color: string;
  scale: number;
  position: [number, number, number];
};

export type TreeConfig = {
  title: string;
  treeModel: string; // KayKit 트리 모델 key (lib/asset-manifest.json), 없으면 기본 도형 트리
  treeColor: string; // KayKit 트리에선 흰색 = 원래 색, 다른 색 = 그 색을 곱해요
  trunkColor: string;
  treeHeight: number; // 0.7 ~ 1.4
  treeWidth: number; // 0.7 ~ 1.4
  starColor: string;
  showStar: boolean;
  lights: boolean; // 반짝이 전구
  snow: boolean; // 눈 내리기
  bgColor: string;
  hideCount: boolean; // 편지 개수 숨기기
  decorations: Decoration[];
};

export type Letter = {
  id: string;
  from: string; // 이름
  memo: string; // 내용
  paper: string; // 편지지 id (lib/papers.ts)
  ornament: string; // 나무에 달릴 KayKit 장식 key (lib/ornaments.ts)
  createdAt: string;
};

/** 다른 사람에게 보이는 편지 (내용 숨김) */
export type PublicLetter = Omit<Letter, "memo"> & { memo?: string };

export const DEFAULT_TREE: TreeConfig = {
  title: "나의 크리스마스 트리",
  treeModel: "christmas_tree_plain", // 빈 트리 (친구들 편지 장식만 보이게)
  treeColor: "#ffffff",
  trunkColor: "#7a4a2a",
  treeHeight: 1,
  treeWidth: 1,
  starColor: "#ffd34d",
  showStar: true, // 빈 트리엔 별이 없어서 켜둬요 (다른 KayKit 트리는 별이 붙어 있음)
  lights: true,
  snow: true,
  bgColor: "#2a1f2e",
  hideCount: false,
  decorations: [],
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const clamp = (n: unknown, lo: number, hi: number, d: number) =>
  typeof n === "number" && isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
const color = (c: unknown, d: string) => (typeof c === "string" && HEX.test(c) ? c : d);

/** 브라우저에서 온 트리 데이터를 안전한 값으로 정리 */
export function sanitizeTree(input: unknown): TreeConfig {
  const t = (input ?? {}) as Partial<TreeConfig>;
  const d = DEFAULT_TREE;
  return {
    title: String(t.title ?? d.title).slice(0, 30) || d.title,
    treeModel: typeof t.treeModel === "string" && /^[a-z0-9_]{1,60}$/.test(t.treeModel) ? t.treeModel : d.treeModel,
    treeColor: color(t.treeColor, d.treeColor),
    trunkColor: color(t.trunkColor, d.trunkColor),
    treeHeight: clamp(t.treeHeight, 0.7, 1.4, 1),
    treeWidth: clamp(t.treeWidth, 0.7, 1.4, 1),
    starColor: color(t.starColor, d.starColor),
    showStar: t.showStar !== false,
    lights: t.lights !== false,
    snow: t.snow !== false,
    bgColor: color(t.bgColor, d.bgColor),
    hideCount: t.hideCount === true,
    decorations: (Array.isArray(t.decorations) ? t.decorations : [])
      .slice(0, 200)
      .map((x) => ({
        id: String(x.id).slice(0, 20),
        type: String(x.type).slice(0, 30),
        color: color(x.color, "#ff4d4d"),
        scale: clamp(x.scale, 0.3, 3, 1),
        position: (Array.isArray(x.position) ? x.position : [0, 0, 0])
          .slice(0, 3)
          .map((n) => clamp(n, -10, 10, 0)) as [number, number, number],
      })),
  };
}

/** 편지를 열어볼 수 있는 날 (기본: 올해 12월 25일 0시 KST). LETTER_OPEN_DATE 로 바꿀 수 있어요 */
export function openDate(now = new Date()): Date {
  const env = process.env.LETTER_OPEN_DATE || process.env.NEXT_PUBLIC_LETTER_OPEN_DATE;
  if (env) return new Date(env);
  return new Date(`${now.getFullYear()}-12-25T00:00:00+09:00`);
}
