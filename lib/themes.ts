// 배경 테마 — 꾸미기 화면의 "🏠 배경"에서 골라요.
// ─────────────────────────────────────────────────────────────
// 레퍼런스: 파스텔 3D 크리스마스 일러스트는 대부분 "밤하늘 아래 떠 있는 눈 섬(디오라마)",
// 방 버전은 "안은 따뜻한 빛 + 창밖은 푸른 밤과 눈 + 줄전구" 구성이에요.
// ─────────────────────────────────────────────────────────────
export type RoomTheme = {
  id: string;
  name: string;
  emoji: string;
  kind: "outdoor" | "room"; // 밤하늘 디오라마 / 방 안
  sky: [string, string, string]; // 하늘 그라데이션 (위 → 가운데 → 지평선)
  snow: string; // 눈 섬·눈 언덕 색
  hills: string; // 먼 언덕 색
  fog: string; // 멀리 갈수록 섞이는 색
  wall: string; // (방) 벽지 기본 색
  floor: string; // (방) 바닥
  bulbs: string[]; // 줄전구 색
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  moon: number; // 달빛(직사광) 세기
  fire: number; // 따뜻한 주황 불빛 세기
};

export const ROOM_THEMES: RoomTheme[] = [
  {
    id: "snowglobe", name: "눈 내리는 밤", emoji: "❄️", kind: "outdoor",
    sky: ["#141a45", "#3d3a86", "#a891d6"], snow: "#f1f2ff", hills: "#c9c3ef", fog: "#7d6fb8",
    wall: "#3a3460", floor: "#e9e6f7", bulbs: ["#ffd98a", "#ffb3c7", "#bfe3ff"],
    hemiSky: "#cfd2ff", hemiGround: "#ffffff", hemi: 0.9, moon: 0.95, fire: 2.5,
  },
  {
    id: "pastelsky", name: "파스텔 밤하늘", emoji: "🌸", kind: "outdoor",
    sky: ["#272257", "#7a5fb0", "#f2b6d2"], snow: "#fff3f8", hills: "#e6c6e6", fog: "#b48ac4",
    wall: "#4a3a66", floor: "#f6e8f1", bulbs: ["#ffe1a8", "#ffc4dd", "#d6c8ff"],
    hemiSky: "#ffd9ef", hemiGround: "#ffffff", hemi: 0.95, moon: 0.9, fire: 2,
  },
  {
    id: "night", name: "포근한 방", emoji: "🕯️", kind: "room",
    sky: ["#0f1638", "#1d2a63", "#3b4a8f"], snow: "#ffffff", hills: "#2c3a72", fog: "#2a2240",
    wall: "#5b4066", floor: "#8a5f4a", bulbs: ["#ffd27a", "#ffb07a", "#fff1c4"],
    hemiSky: "#ffe9d0", hemiGround: "#4a3040", hemi: 0.75, moon: 0.6, fire: 7,
  },
];

export const DEFAULT_THEME = "snowglobe";
export const getTheme = (id: string) => ROOM_THEMES.find((t) => t.id === id) ?? ROOM_THEMES[0];
