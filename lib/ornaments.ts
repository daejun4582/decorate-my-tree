// 편지로 달 수 있는 장식 목록 (서버/브라우저 공용, three.js 없이)
import manifest from "./asset-manifest.json";

type M = { key: string; name: string; file: string; category: string };
const models = manifest as M[];

/** KayKit "ornament" 분류 모델들. KayKit이 없으면 기본 도형 key */
export const LETTER_ORNAMENTS: { key: string; name: string; file?: string }[] = models.some((m) => m.category === "ornament")
  ? models.filter((m) => m.category === "ornament").map(({ key, name, file }) => ({ key, name, file }))
  : [{ key: "ball", name: "방울" }, { key: "star", name: "작은별" }];

export const isLetterOrnament = (key: string) => LETTER_ORNAMENTS.some((o) => o.key === key);
/** 예전 편지처럼 장식 정보가 없으면 id로 하나 골라줘요 */
export function ornamentOf(l: { id: string; ornament?: string }) {
  if (l.ornament && isLetterOrnament(l.ornament)) return l.ornament;
  let h = 0;
  for (const c of l.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return LETTER_ORNAMENTS[h % LETTER_ORNAMENTS.length].key;
}
