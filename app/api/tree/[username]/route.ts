// 누구나 볼 수 있는 트리 + 편지 목록
import { NextResponse } from "next/server";
import { currentUsername, getUser } from "@/lib/auth";
import { getTree, listLetters } from "@/lib/db";
import { ornamentOf } from "@/lib/ornaments";
import { DEFAULT_TREE, openDate, sanitizeTree } from "@/lib/types";

export async function GET(_: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const user = await getUser(username.toLowerCase());
  if (!user) return NextResponse.json({ error: "없는 트리예요." }, { status: 404 });

  // 로그인 확인 / 트리 / 편지를 한꺼번에 (DB를 차례로 기다리지 않게)
  const [me, savedTree, rawLetters] = await Promise.all([
    currentUsername(),
    getTree(user.username),
    listLetters(user.username),
  ]);
  const isOwner = me === user.username;
  const tree = sanitizeTree(savedTree ?? DEFAULT_TREE);
  const opens = openDate();
  // 편지 내용은 트리 주인만, 크리스마스 당일부터 볼 수 있어요
  const canRead = isOwner && Date.now() >= opens.getTime();
  const letters = rawLetters.map((l) => ({ ...l, ornament: ornamentOf(l), memo: canRead ? l.memo : undefined }));

  return NextResponse.json({
    owner: { username: user.username, nickname: user.nickname, hasTree: user.hasTree },
    isOwner, canRead, openDate: opens.toISOString(), tree, letters,
  });
}
