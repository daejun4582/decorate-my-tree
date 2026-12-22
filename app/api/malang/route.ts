// 내 말랑 친구 + 미션 진행도 (어디서나 따라다니는 말랑 비서가 써요)
import { NextResponse } from "next/server";
import { clearTicket, currentUser, getUser, readTicket } from "@/lib/auth";
import { claimLetter, getMalang, myAsks, hasKakao, listReplies, malangCounts, markFriend, updateMalang } from "@/lib/db";
import { kakaoReady } from "@/lib/kakao";
import { DEFAULT_ACC, MALANG_MISSIONS, isMalangAcc, isMalangFriend, malangUnlocked, type MalangAcc, type MalangFriend, type MalangMetrics } from "@/lib/malang";

const UNLOCK_ALL = new Set((process.env.MALANG_UNLOCK_ALL ?? "").split(",").map((u) => u.trim().toLowerCase()).filter(Boolean));

/** 사용자가 직접 '없음'을 골랐을 때 저장하는 값 (DB 기본값 "plain" 과 구분해요) */
const ACC_NONE = "none";

async function state(username: string, hasTree: boolean) {
  const [m, c, r, asked] = await Promise.all([getMalang(username), malangCounts(username), listReplies(username), hasTree ? [] : myAsks(username)]);
  const metrics: MalangMetrics = {
    signup: 1, tree: hasTree ? 1 : 0, shared: m.shared ? 1 : 0,
    wrote: c.wrote, received: c.received, saved: c.saved, invited: c.invited, squish: m.squish, replied: r.done.length,
  };
  // 운영자가 열어 준 계정: 환경 변수 MALANG_UNLOCK_ALL="아이디1,아이디2" 에 있으면 미션을 모두 끝낸 걸로 쳐요
  if (UNLOCK_ALL.has(username)) for (const ms of MALANG_MISSIONS) metrics[ms.metric] = Math.max(metrics[ms.metric], ms.goal);
  const { friends, accs } = malangUnlocked(metrics);
  // 고른 게 (예전 기록이라) 잠겨 있으면 열린 것으로
  const friend: MalangFriend = isMalangFriend(m.friend) && friends.has(m.friend) ? m.friend : "mochi";
  // 꾸미기: 저장된 "plain" 은 예전 기본값이라 🎅 산타 모자로 보여 줘요. 직접 '없음'을 고르면 "none" 으로 저장해요
  const acc: MalangAcc = m.acc === ACC_NONE ? "plain" : isMalangAcc(m.acc) && m.acc !== "plain" && accs.has(m.acc) ? m.acc : DEFAULT_ACC;
  return { friend, acc, metrics, unlockedFriends: [...friends], unlockedAccs: [...accs], replies: r.waiting, replied: r.done, maybe: r.maybe, asked };
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ user: null });
  // 가입하기 전에 쓴 편지가 있으면 이제 내 기록으로 옮겨요
  const wrote = await readTicket("guest_wrote");
  if (wrote) {
    if (wrote.to !== user.username && (await getUser(wrote.to))) {
      await markFriend(user.username, wrote.to, "wrote");
      if (wrote.id) await claimLetter(wrote.to, wrote.id, user.username);
    }
    await clearTicket("guest_wrote");
  }
  const [s, linked] = await Promise.all([state(user.username, user.hasTree), kakaoReady() ? hasKakao(user.username) : true]);
  return NextResponse.json({ user: user.username, kakaoLinked: linked, ...s }); // 카카오를 연결 안 했으면 말랑이가 알려 줘요
}

/** { friend?, acc? } 고르기 (열린 것만) / { shared: true } 공유했어요 / { squish: n } 말랑한 횟수 더하기 */
export async function PATCH(req: Request) {
  const user = await currentUser();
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
    patch.acc = body.acc === "plain" ? ACC_NONE : body.acc;
  }
  if (body.shared === true) patch.shared = true;
  // 한 번에 너무 많이 더하지 못하게 (말랑 버튼을 막 누르는 건 괜찮아요)
  if (typeof body.squish === "number" && isFinite(body.squish)) patch.squishAdd = Math.max(0, Math.min(60, Math.floor(body.squish)));

  await updateMalang(user.username, patch);
  return NextResponse.json({ user: user.username, ...(await state(user.username, user.hasTree)) });
}
