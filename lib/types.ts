// 트리 / 편지 데이터 모양 (서버와 브라우저가 같이 씁니다)
import { ROOM_THEMES } from "./themes";

const ROOM_THEME_IDS = ROOM_THEMES.map((t) => t.id);

export type Decoration = {
  id: string;
  type: string; // lib/assets.ts 의 ASSETS 키
  color: string;
  scale: number;
  position: [number, number, number];
  rotation?: number; // 바라보는 방향 (라디안, 0 = 카메라 정면). 없으면 예전처럼 트리 바깥쪽
  abs?: boolean; // true = position 이 실제 자리. 없으면 예전 방식(트리 크기에 비례) → 꾸미기 화면을 열면 바뀌어요
};

export type TreeConfig = {
  title: string;
  treeModel: string; // KayKit 트리 모델 key (lib/asset-manifest.json), 없으면 기본 도형 트리
  treeColor: string; // KayKit 트리에선 흰색 = 원래 색, 다른 색 = 그 색을 곱해요
  pastelPalette: string; // 파스텔 클레이 트리 색 조합 (lib/pastelTree.ts)
  pastelBase: boolean; // 파스텔 트리 아래 눈 구름 받침 (끄면 나무 밑동이 보여요)
  trunkColor: string;
  treeHeight: number; // 0.7 ~ 1.4
  treeWidth: number; // 0.7 ~ 1.4
  starColor: string;
  showStar: boolean;
  lights: boolean; // 반짝이 전구
  glow: number; // 불빛 세기 (0.5 은은하게 / 1 보통 / 1.6 반짝반짝)
  bulbs: "warm" | "candy"; // 전구 색: 노란빛 / 알록달록
  snow: boolean; // 눈 내리기
  bgColor: string; // 벽지 색
  roomTheme: string; // 방 테마 id (lib/themes.ts)
  hideCount: boolean; // 편지 개수 숨기기
  decorations: Decoration[];
};

export type Letter = {
  id: string;
  from: string; // 이름
  memo: string; // 내용
  paper: string; // 편지지 id (lib/papers.ts)
  ornament: string; // 나무에 달릴 KayKit 장식 key (lib/ornaments.ts)
  size?: number; // 장식 크기 (0.75 작게 / 1 보통 / 1.35 크게)
  createdAt: string;
};

/** 다른 사람에게 보이는 편지 (내용 숨김) */
export type PublicLetter = Omit<Letter, "memo"> & { memo?: string };

export const DEFAULT_TREE: TreeConfig = {
  title: "나의 크리스마스 트리",
  treeModel: "pastel_clay", // 새로 가입하면 파스텔 클레이 트리 (KayKit 트리도 고를 수 있어요)
  treeColor: "#ffffff",
  pastelPalette: "lavender",
  pastelBase: true,
  trunkColor: "#7a4a2a",
  treeHeight: 1,
  treeWidth: 1,
  starColor: "#ffd34d",
  showStar: true, // 빈 트리엔 별이 없어서 켜둬요 (다른 KayKit 트리는 별이 붙어 있음)
  lights: true,
  glow: 1,
  bulbs: "warm",
  snow: true,
  bgColor: "#5b4066",
  roomTheme: "snowglobe",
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
    pastelBase: t.pastelBase !== false,
    pastelPalette: typeof t.pastelPalette === "string" && /^[a-z]{1,20}$/.test(t.pastelPalette) ? t.pastelPalette : d.pastelPalette,
    trunkColor: color(t.trunkColor, d.trunkColor),
    treeHeight: clamp(t.treeHeight, 0.7, 1.4, 1),
    treeWidth: clamp(t.treeWidth, 0.7, 1.4, 1),
    starColor: color(t.starColor, d.starColor),
    showStar: t.showStar !== false,
    lights: t.lights !== false,
    glow: clamp(t.glow, 0.5, 1.6, d.glow),
    bulbs: t.bulbs === "candy" ? "candy" : "warm",
    snow: t.snow !== false,
    // 예전 기본 벽지(밤색)였던 트리는 새 기본 테마로 바꿔줘요
    bgColor: color(t.bgColor, d.bgColor),
    roomTheme: typeof t.roomTheme === "string" && ROOM_THEME_IDS.includes(t.roomTheme) ? t.roomTheme : d.roomTheme,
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
        ...(typeof x.rotation === "number" && isFinite(x.rotation) ? { rotation: clamp(x.rotation, -7, 7, 0) } : {}),
        ...(x.abs === true ? { abs: true } : {}),
      })),
  };
}

/**
 * 편지를 열어볼 수 있는 날 (12월 25일 0시, 한국 시간). LETTER_OPEN_DATE 로 바꿀 수 있어요.
 * 1~2월은 아직 '지난 크리스마스'로 쳐요 (해가 바뀌어도 편지가 다시 잠기지 않게). 3월부터 다음 크리스마스를 세요.
 * 편지마다 쓴 날(createdAt)을 넣으면 그 편지가 열리는 날이 나와요 → 작년 편지는 계속 읽을 수 있어요.
 */
export function openDate(now = new Date()): Date {
  const env = process.env.LETTER_OPEN_DATE || process.env.NEXT_PUBLIC_LETTER_OPEN_DATE;
  if (env) return new Date(env);
  const kst = new Date(now.getTime() + 9 * 3600_000); // 서버(UTC)에서도 한국 날짜로
  const year = kst.getUTCFullYear() - (kst.getUTCMonth() < 2 ? 1 : 0);
  return new Date(`${year}-12-25T00:00:00+09:00`);
}

/** 편지 장식 크기: 작게 / 보통 / 크게 */
export const LETTER_SIZES = [
  { value: 0.75, label: "작게" },
  { value: 1, label: "보통" },
  { value: 1.35, label: "크게" },
];
export const letterSize = (n: unknown) => {
  const v = typeof n === "number" && isFinite(n) ? n : 1;
  return Math.min(1.6, Math.max(0.6, v));
};

/** 예전 방식(트리 크기에 비례해 저장된) 소품 위치를 실제 자리로 바꿔요. 보이는 자리는 그대로예요 */
export function toAbsoluteDecorations(t: TreeConfig): TreeConfig {
  if (t.decorations.every((d) => d.abs)) return t;
  return {
    ...t,
    decorations: t.decorations.map((d) =>
      d.abs
        ? d
        : {
            ...d,
            abs: true,
            position: [+(d.position[0] * t.treeWidth).toFixed(3), +(d.position[1] * t.treeHeight).toFixed(3), +(d.position[2] * t.treeWidth).toFixed(3)] as [number, number, number],
          },
    ),
  };
}
