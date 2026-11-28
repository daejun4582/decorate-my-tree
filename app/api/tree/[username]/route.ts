// 누구나 볼 수 있는 트리 + 편지 목록
import { NextResponse } from "next/server";
import { currentUsername, getUser } from "@/lib/auth";
import { readAll, readJSON } from "@/lib/store";
import { ornamentOf } from "@/lib/ornaments";
import { DEFAULT_TREE, openDate, sanitizeTree, type Letter, type TreeConfig } from "@/lib/types";

export async function GET(_: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const user = await getUser(username.toLowerCase());
  if (!user) return NextResponse.json({ error: "없는 트리예요." }, { status: 404 });

  const isOwner = (await currentUsername()) === user.username;
  const tree = sanitizeTree((await readJSON<TreeConfig>(`trees/${user.username}.json`)) ?? DEFAULT_TREE);
  const opens = openDate();
  // 편지 내용은 트리 주인만, 크리스마스 당일부터 볼 수 있어요
  const canRead = isOwner && Date.now() >= opens.getTime();
  const letters = (await readAll<Letter>(`letters/${user.username}/`))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((l) => ({ ...l, ornament: ornamentOf(l), memo: canRead ? l.memo : undefined }));

  return NextResponse.json({
    owner: { username: user.username, nickname: user.nickname, hasTree: user.hasTree },
    isOwner, canRead, openDate: opens.toISOString(), tree, letters,
  });
}
