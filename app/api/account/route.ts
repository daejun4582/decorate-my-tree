// 회원 탈퇴 (로그인한 본인) — 아이디를 직접 입력하고, 비밀번호가 있으면 비밀번호도 확인해요
import { NextResponse } from "next/server";
import { checkPassword, clearSession, clearTicket, currentUser, isAdmin } from "@/lib/auth";
import { deleteUser } from "@/lib/db";
import { RESET_COOKIE } from "@/lib/kakao";
import { allow, clientIp } from "@/lib/rate-limit";

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  if (!allow(`account:${user.username}:${clientIp(req)}`, 10, 10 * 60_000))
    return NextResponse.json({ error: "너무 많이 시도했어요. 10분 뒤에 다시 해 주세요." }, { status: 429 });
  // 운영자 아이디가 비면 다른 사람이 그 아이디로 가입해 운영자가 될 수 있어요
  if (isAdmin(user.username)) return NextResponse.json({ error: "운영자 계정은 여기서 탈퇴할 수 없어요." }, { status: 403 });
  const body = ((await req.json().catch(() => null)) ?? {}) as { username?: unknown; password?: unknown };
  if (String(body.username ?? "").trim().toLowerCase() !== user.username)
    return NextResponse.json({ error: "아이디가 달라요. 내 아이디를 그대로 써 주세요." }, { status: 400 });
  if (user.hash && !checkPassword(user, String(body.password ?? "")))
    return NextResponse.json({ error: "비밀번호가 틀렸어요." }, { status: 403 });
  await deleteUser(user.username);
  await clearSession();
  await clearTicket(RESET_COOKIE);
  return NextResponse.json({ ok: true });
}
