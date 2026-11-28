// 내 친구 목록 — 로그인한 사람만, 자기 목록만 볼 수 있어요
//   GET            : 내 친구 (⭐ 저장한 친구 + 편지를 써 준 트리)
//   POST {username}: ⭐ 친구 추가
//   DELETE ?username=: ⭐ 친구 빼기
import { NextResponse } from "next/server";
import { currentUsername, getUser, USERNAME_RE } from "@/lib/auth";
import { listFriends, markFriend, unsaveFriend } from "@/lib/db";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };
const needLogin = () => NextResponse.json({ error: "로그인하면 친구를 저장할 수 있어요." }, { status: 401, headers: noStore });

export async function GET() {
  const me = await currentUsername();
  if (!me) return needLogin();
  return NextResponse.json({ friends: await listFriends(me) }, { headers: noStore });
}

export async function POST(req: Request) {
  const me = await currentUsername();
  if (!me) return needLogin();
  const { username } = await req.json().catch(() => ({}));
  const name = String(username ?? "").trim().toLowerCase();
  if (!USERNAME_RE.test(name) || name === me) return NextResponse.json({ error: "추가할 수 없는 아이디예요." }, { status: 400, headers: noStore });
  if (!(await getUser(name))) return NextResponse.json({ error: "없는 친구예요." }, { status: 404, headers: noStore });
  await markFriend(me, name, "saved");
  return NextResponse.json({ ok: true }, { headers: noStore });
}

export async function DELETE(req: Request) {
  const me = await currentUsername();
  if (!me) return needLogin();
  const name = (new URL(req.url).searchParams.get("username") ?? "").toLowerCase();
  if (!USERNAME_RE.test(name)) return NextResponse.json({ error: "잘못된 아이디예요." }, { status: 400, headers: noStore });
  await unsaveFriend(me, name);
  return NextResponse.json({ ok: true }, { headers: noStore });
}
