// 선물(말랑 친구·꾸미기·효과) 그림 하나 — 말풍선, 큰 창, 미션 도감이 같이 써요
import { malangArt, type MalangReward } from "@/lib/malang";

export default function GiftIcon({ gift }: { gift: MalangReward }) {
  if (gift.kind === "fx") return <b className="gift-heart" aria-hidden>♥</b>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={gift.kind === "friend" ? malangArt(gift.id, "plain") : malangArt("mochi", gift.id)} alt="" />;
}
