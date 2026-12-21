// 편지 달기 — 친구 트리를 찾아 들어와서 장식(편지)을 달아요 (로그인 없이도 가능)
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { currentUsername, getUser, setTicket } from "@/lib/auth";
import { addLetter, markFriend } from "@/lib/db";
import { PAPERS } from "@/lib/papers";
import { isLetterOrnament } from "@/lib/ornaments";
import { letterSize, type Letter } from "@/lib/types";

export async function POST(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const user = await getUser(username.toLowerCase());
  if (!user) return NextResponse.json({ error: "없는 트리예요." }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const from = String(body.from ?? "").trim().slice(0, 20);
  const memo = String(body.memo ?? "").trim().slice(0, 500);
  const ornament = String(body.ornament ?? "");
  // 편지지는 안 고르면 기본 편지지
  const paper = PAPERS.some((p) => p.id === body.paper) ? String(body.paper) : PAPERS[0].id;

  // 학생 아이디어: 이름 + 메모 + 이미지(장식) 고르기 — if (셋 다 작성해) 통과 else "셋다 작성하세요!!!"
  if (!from || !memo || !isLetterOrnament(ornament))
    return NextResponse.json({ error: "셋다 작성하세요!!!" }, { status: 400 });

  const letter: Letter = {
    id: Date.now().toString(36) + randomBytes(3).toString("hex"),
    from, memo, paper, ornament,
    size: letterSize(body.size),
    createdAt: new Date().toISOString(),
  };
  // 로그인한 친구가 썼으면 기록해 두고, 그 친구의 "내 친구" 목록에 이 트리를 자동으로 넣어요
  const me = await currentUsername();
  await addLetter(user.username, letter, me);
  if (me && me !== user.username) await markFriend(me, user.username, "wrote");
  // 로그인 안 하고 썼으면 잠깐 기억해 둬요 → 곧 가입하면 '편지 쓰기' 미션으로 쳐 줘요 (app/api/malang)
  if (!me) await setTicket("guest_wrote", { to: user.username }, 60);
  return NextResponse.json({ ok: true, letter: { ...letter, memo: undefined } });
}
