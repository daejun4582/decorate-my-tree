// 내 트리 불러오기 / 저장하기 (로그인 필요)
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { getTree, saveTree } from "@/lib/db";
import { DEFAULT_TREE, sanitizeTree, type TreeConfig } from "@/lib/types";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const tree = sanitizeTree((await getTree(user.username)) ?? DEFAULT_TREE);
  return NextResponse.json({ tree });
}

export async function PUT(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  // 깨진 요청이 원래 트리를 기본 모양으로 덮어쓰지 않게
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || typeof body.title !== "string" || !Array.isArray(body.decorations))
    return NextResponse.json({ error: "저장할 내용을 읽지 못했어요. 다시 해 주세요." }, { status: 400 });
  const tree = sanitizeTree(body);
  await saveTree(user.username, tree);
  return NextResponse.json({ ok: true });
}

