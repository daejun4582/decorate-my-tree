// 편지 지우기(DELETE ?id=) — 트리 주인만
// 편지 달기 — 친구 트리를 찾아 들어와서 장식(편지)을 달아요 (로그인 없이도 가능)
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { currentUsername, getUser, setTicket } from "@/lib/auth";
import { addLetter, askReply, deleteLetter, markFriend, settleReply } from "@/lib/db";
import { PAPERS } from "@/lib/papers";
import { isLetterOrnament } from "@/lib/ornaments";
import { allow, clientIp } from "@/lib/rate-limit";
import { letterSize, type Letter } from "@/lib/types";

export async function POST(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const user = await getUser(username.toLowerCase());
  if (!user) return NextResponse.json({ error: "없는 트리예요." }, { status: 404 });

  const body = (await req.json().catch(() => null)) ?? {};
  const from = String(body.from ?? "").trim().slice(0, 20);
  const memo = String(body.memo ?? "").trim().slice(0, 500);
  const ornament = String(body.ornament ?? "");
  // 편지지는 안 고르면 기본 편지지
  const paper = PAPERS.some((p) => p.id === body.paper) ? String(body.paper) : PAPERS[0].id;

  // 학생 아이디어: 이름 + 메모 + 이미지(장식) 고르기 — if (셋 다 작성해) 통과 else "셋다 작성하세요!!!"
  if (!from || !memo || !isLetterOrnament(ornament))
    return NextResponse.json({ error: "셋다 작성하세요!!!" }, { status: 400 });

  // 한 트리에 편지를 쏟아붓지 못하게 (한 반이 같은 와이파이로 써도 넉넉하게)
  if (!allow(`letter:${user.username}:${clientIp(req)}`, 20, 60_000))
    return NextResponse.json({ error: "편지가 너무 많이 달리고 있어요. 1분 뒤에 다시 해 주세요." }, { status: 429 });

  const letter: Letter = {
    id: Date.now().toString(36) + randomBytes(3).toString("hex"),
    from, memo, paper, ornament,
    size: letterSize(body.size),
    createdAt: new Date().toISOString(),
  };
  // 로그인한 친구가 썼으면 기록해 두고, 그 친구의 "내 친구" 목록에 이 트리를 자동으로 넣어요
  const me = await currentUsername();
  await addLetter(user.username, letter, me);
  if (me && me !== user.username) {
    await Promise.all([markFriend(me, user.username, "wrote"), settleReply(me, user.username, "done")]); // 이 편지가 답장이에요
    if (body.reply === true) await askReply(me, user.username); // '답장 받기'를 켜고 썼을 때만 내 트리를 알려 줘요
  }
  // 로그인 안 하고 썼으면 하루 동안 기억해 둬요 → 가입하면 '편지 쓰기' 미션으로 쳐 주고, 원하면 답장도 부탁해요 (app/api/malang)
  if (!me) await setTicket("guest_wrote", { to: user.username, id: letter.id }, 24 * 60);
  return NextResponse.json({ ok: true, letter: { ...letter, memo: undefined } });
}


export async function DELETE(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const owner = (await params).username.toLowerCase();
  const me = await currentUsername();
  if (!me) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  if (me !== owner) return NextResponse.json({ error: "내 트리의 편지만 지울 수 있어요." }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9]{6,40}$/.test(id) || !(await deleteLetter(me, id)))
    return NextResponse.json({ error: "이미 지워진 편지예요." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
