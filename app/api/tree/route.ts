// 내 트리 불러오기 / 저장하기 (로그인 필요)
import { NextResponse } from "next/server";
import { currentUsername, getUser, saveUser } from "@/lib/auth";
import { readJSON, writeJSON } from "@/lib/store";
import { DEFAULT_TREE, sanitizeTree, type TreeConfig } from "@/lib/types";

export async function GET() {
  const name = await currentUsername();
  if (!name) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const tree = sanitizeTree((await readJSON<TreeConfig>(`trees/${name}.json`)) ?? DEFAULT_TREE);
  return NextResponse.json({ tree });
}

export async function PUT(req: Request) {
  const name = await currentUsername();
  const user = name ? await getUser(name) : null;
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const tree = sanitizeTree(await req.json().catch(() => null));
  await writeJSON(`trees/${user.username}.json`, tree);
  if (!user.hasTree) await saveUser({ ...user, hasTree: true });
  return NextResponse.json({ ok: true });
}
