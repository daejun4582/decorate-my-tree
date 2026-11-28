// 편지지 목록 — 학생 아이디어의 "배열로 이미지 나열해" 부분
// 이미지를 쓰고 싶으면 public/papers/ 에 png를 넣고 image: "/papers/xxx.png" 를 추가하세요.
export type Paper = {
  id: string;
  name: string;
  emoji: string;
  bg: string; // CSS background
  ink: string; // 글자색
  envelope: string; // 트리에 달릴 편지봉투 색
  image?: string;
};

export const PAPERS: Paper[] = [
  { id: "snow", name: "눈송이", emoji: "❄️", bg: "linear-gradient(160deg,#eaf6ff,#c9e6ff)", ink: "#1d3b5c", envelope: "#9fd3ff" },
  { id: "santa", name: "산타", emoji: "🎅", bg: "repeating-linear-gradient(45deg,#fff3f3 0 14px,#ffe0e0 14px 28px)", ink: "#8a1f1f", envelope: "#ff5a5a" },
  { id: "tree", name: "트리", emoji: "🎄", bg: "linear-gradient(160deg,#effbef,#cdeccf)", ink: "#1e5a2c", envelope: "#4cc46a" },
  { id: "gift", name: "선물", emoji: "🎁", bg: "radial-gradient(circle at 20% 20%,#fff7d6,#ffe39a)", ink: "#7a5200", envelope: "#ffc93c" },
  { id: "night", name: "밤하늘", emoji: "🌙", bg: "linear-gradient(160deg,#2b3566,#151a3a)", ink: "#fdf6d8", envelope: "#8f7dff" },
  { id: "candy", name: "캔디", emoji: "🍬", bg: "repeating-linear-gradient(-45deg,#fff 0 12px,#ffd6ea 12px 24px)", ink: "#8a1f5a", envelope: "#ff8cc6" },
];

export const getPaper = (id: string) => PAPERS.find((p) => p.id === id) ?? PAPERS[0];
