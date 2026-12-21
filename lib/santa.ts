// 🎅 의문의 산타 — 트리를 완성한 사람 모두에게 한 통씩 달리는 편지
// DB에 저장하지 않고 트리를 보여 줄 때 붙여요 → 미션('편지 받기')과 운영자 현황판 숫자에는 안 들어가요
import { isLetterOrnament } from "./ornaments";
import type { Letter } from "./types";

export const SANTA_ID = "santa";
const SIGN = "\n\n— 메리 트리스마스 산타가 🎅";

/** 이 중 하나가 달려요 (아이디로 정해서 다시 열어도 같은 편지). 순서를 바꾸거나 더하면 이미 달린 편지의 내용도 바뀌어요 */
const MEMOS = [
  "올해도 여기까지 오느라 수고 많았어요.\n착한 아이 명단을 확인했는데, 당신 이름이 있더라고요.\n\n메리 크리스마스!",
  "굴뚝이 없어서 트리로 들어왔어요.\n생각보다 트리가 예뻐서 한참 구경하다 가요.\n\n따뜻한 크리스마스 보내요!",
  "루돌프가 당신 트리 앞에서 안 움직이려고 해서 혼났어요.\n마음에 들었나 봐요.\n\n오늘은 맛있는 거 꼭 챙겨 먹기!",
  "선물 자루를 뒤져 보니 '좋은 일 하나'가 남아 있길래 두고 가요.\n언제 열릴지는 비밀이에요.\n\n메리 크리스마스!",
  "올해 잘한 일이 하나도 생각 안 난다고요?\n제 장부에는 꽤 많이 적혀 있던데요.\n\n스스로에게도 고맙다고 말해 주는 크리스마스가 되길!",
  "쿠키 하나 먹고 가요. 맛있었어요.\n대신 새해에 쓸 행운을 조금 놓고 갈게요.\n\n남은 겨울도 따뜻하게 보내요!",
];
const ORNAMENTS = ["present_sphere_a_red", "gingerbread_man", "candycane_small", "bell_decorated"];

export function santaLetter(user: { username: string; createdAt: string }): Letter {
  let h = 7;
  for (const c of user.username) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const ornament = ORNAMENTS[(h >>> 8) % ORNAMENTS.length];
  return {
    id: SANTA_ID, from: "의문의 산타", memo: MEMOS[h % MEMOS.length] + SIGN, paper: "santa",
    ornament: isLetterOrnament(ornament) ? ornament : "", // 없는 장식이면 ornamentOf 가 골라 줘요
    size: 1, createdAt: user.createdAt,
  };
}
