// 내 트리 불러오기 / 저장하기 (로그인 필요)
import { NextResponse } from "next/server";
import { currentUsername, getUser } from "@/lib/auth";
import { getTree, saveTree } from "@/lib/db";
import { DEFAULT_TREE, sanitizeTree, type TreeConfig } from "@/lib/types";
import { isMalangAcc, isMalangFriend } from "@/lib/malang";

export async function GET() {
  const name = await currentUsername();
  if (!name) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const tree = sanitizeTree((await getTree(name)) ?? DEFAULT_TREE);
  return NextResponse.json({ tree });
}

export async function PUT(req: Request) {
  const name = await currentUsername();
  const user = name ? await getUser(name) : null;
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const tree = sanitizeTree(await req.json().catch(() => null));
  await saveTree(user.username, tree);
  return NextResponse.json({ ok: true });
}

/** 말랑 친구 설정만 바꾸기 (트리 화면의 🧸 설정창에서) — 다른 트리 설정은 그대로 둬요 */
export async function PATCH(req: Request) {
  const name = await currentUsername();
  const user = name ? await getUser(name) : null;
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const body = ((await req.json().catch(() => null)) ?? {}) as Partial<Pick<TreeConfig, "mascot" | "mascotFriend" | "mascotAcc">>;
  const cur = sanitizeTree((await getTree(user.username)) ?? DEFAULT_TREE);
  const next = sanitizeTree({
    ...cur,
    ...(typeof body.mascot === "boolean" ? { mascot: body.mascot } : {}),
    ...(isMalangFriend(body.mascotFriend) ? { mascotFriend: body.mascotFriend } : {}), // 모르는 값은 무시하고 지금 것 유지
    ...(isMalangAcc(body.mascotAcc) ? { mascotAcc: body.mascotAcc } : {}),
  });
  await saveTree(user.username, next);
  return NextResponse.json({ ok: true, mascot: next.mascot, mascotFriend: next.mascotFriend, mascotAcc: next.mascotAcc });
}
