// 내 말랑 친구 + 미션 진행도 (어디서나 따라다니는 말랑 비서가 써요)
import { NextResponse } from "next/server";
import { currentUsername, getUser } from "@/lib/auth";
import { getMalang, malangCounts, updateMalang } from "@/lib/db";
import { isMalangAcc, isMalangFriend, malangUnlocked, type MalangAcc, type MalangFriend, type MalangMetrics } from "@/lib/malang";

async function state(username: string, hasTree: boolean) {
  const [m, c] = await Promise.all([getMalang(username), malangCounts(username)]);
  const metrics: MalangMetrics = {
    signup: 1, tree: hasTree ? 1 : 0, shared: m.shared ? 1 : 0,
    wrote: c.wrote, received: c.received, saved: c.saved, invited: c.invited, squish: m.squish,
  };
  const { friends, accs } = malangUnlocked(metrics);
  // 고른 게 (예전 기록이라) 잠겨 있으면 열린 것으로
  const friend: MalangFriend = isMalangFriend(m.friend) && friends.has(m.friend) ? m.friend : "mochi";
  const acc: MalangAcc = isMalangAcc(m.acc) && accs.has(m.acc) ? m.acc : "plain";
  return { friend, acc, metrics, unlockedFriends: [...friends], unlockedAccs: [...accs] };
}

export async function GET() {
  const name = await currentUsername();
  const user = name ? await getUser(name) : null;
  if (!user) return NextResponse.json({ user: null });
  return NextResponse.json({ user: user.username, ...(await state(user.username, user.hasTree)) });
}

/** { friend?, acc? } 고르기 (열린 것만) / { shared: true } 공유했어요 / { squish: n } 말랑한 횟수 더하기 */
export async function PATCH(req: Request) {
  const name = await currentUsername();
  const user = name ? await getUser(name) : null;
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const body = ((await req.json().catch(() => null)) ?? {}) as { friend?: unknown; acc?: unknown; shared?: unknown; squish?: unknown };

  const cur = await state(user.username, user.hasTree);
  const patch: { friend?: string; acc?: string; shared?: boolean; squishAdd?: number } = {};
  if (isMalangFriend(body.friend)) {
    if (!cur.unlockedFriends.includes(body.friend)) return NextResponse.json({ error: "아직 잠겨 있어요." }, { status: 403 });
    patch.friend = body.friend;
  }
  if (isMalangAcc(body.acc)) {
    if (!cur.unlockedAccs.includes(body.acc)) return NextResponse.json({ error: "아직 잠겨 있어요." }, { status: 403 });
    patch.acc = body.acc;
  }
  if (body.shared === true) patch.shared = true;
  // 한 번에 너무 많이 더하지 못하게 (말랑 버튼을 막 누르는 건 괜찮아요)
  if (typeof body.squish === "number" && isFinite(body.squish)) patch.squishAdd = Math.max(0, Math.min(60, Math.floor(body.squish)));

  await updateMalang(user.username, patch);
  return NextResponse.json({ user: user.username, ...(await state(user.username, user.hasTree)) });
}
