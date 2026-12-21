// 내 친구 목록 — 로그인한 사람만, 자기 목록만 볼 수 있어요
//   GET            : 내 친구 (⭐ 저장한 친구 + 편지를 써 준 트리)
//   POST {username}: ⭐ 친구 추가
//   PATCH {username}: 💌 편지를 써 준 친구에게 답장 받고 싶다고 알리기 (그 친구에게 내 트리가 보여요)
//   DELETE ?username=: ⭐ 친구 빼기 / ?reply=: 답장 부탁을 목록에서 지우기 / ?match=: 이름만 같은 다른 사람이에요
//   PATCH {match}  : 이름이 같은 회원이 편지를 쓴 그 친구가 맞아요
import { NextResponse } from "next/server";
import { currentUsername, getUser, USERNAME_RE } from "@/lib/auth";
import { askReply, listFriends, markFriend, settleMatch, settleReply, unsaveFriend } from "@/lib/db";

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

export async function PATCH(req: Request) {
  const me = await currentUsername();
  if (!me) return needLogin();
  const { username, match } = await req.json().catch(() => ({}));
  if (match !== undefined)
    return (await settleMatch(me, String(match), true)) ? NextResponse.json({ ok: true }, { headers: noStore }) : NextResponse.json({ error: "다시 확인해 주세요." }, { status: 404, headers: noStore });
  const name = String(username ?? "").trim().toLowerCase();
  if (!USERNAME_RE.test(name) || !(await askReply(me, name))) return NextResponse.json({ error: "편지를 써 준 친구에게만 할 수 있어요." }, { status: 400, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
}

export async function DELETE(req: Request) {
  const me = await currentUsername();
  if (!me) return needLogin();
  const q = new URL(req.url).searchParams, asked = q.get("reply")?.toLowerCase();
  if (asked && USERNAME_RE.test(asked)) {
    await settleReply(me, asked, null);
    return NextResponse.json({ ok: true }, { headers: noStore });
  }
  const other = q.get("match");
  if (other) {
    await settleMatch(me, other, false);
    return NextResponse.json({ ok: true }, { headers: noStore });
  }
  const name = (q.get("username") ?? "").toLowerCase();
  if (!USERNAME_RE.test(name)) return NextResponse.json({ error: "잘못된 아이디예요." }, { status: 400, headers: noStore });
  await unsaveFriend(me, name);
  return NextResponse.json({ ok: true }, { headers: noStore });
}
