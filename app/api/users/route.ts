// 친구 찾기 — 아이디를 "정확히" 입력했을 때만 그 친구 한 명을 알려줘요.
// 전체 목록이나 부분 검색은 없어요 (모르는 사람 트리를 훑어보지 못하게).
// 아이디, 닉네임만 보내고 비밀번호 정보는 절대 안 보내요.
import { NextResponse } from "next/server";
import { getUser, USERNAME_RE } from "@/lib/auth";
import { allow, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  // 한 IP에서 1분에 120번까지 (교실처럼 같은 IP를 여럿이 써도 넉넉하게)
  if (!allow(`users:${clientIp(req)}`, 120, 60_000))
    return NextResponse.json(
      { error: "너무 많이 찾았어요. 잠시 뒤에 다시 해주세요." },
      { status: 429, headers: { ...noStore, "Retry-After": "60" } },
    );

  const raw = new URL(req.url).searchParams.get("username") ?? "";
  // 길이부터 확인하고, 허용된 글자(영어 소문자/숫자/_)만 통과
  const name = raw.length <= 40 ? raw.trim().toLowerCase() : "";
  if (!USERNAME_RE.test(name))
    return NextResponse.json(
      { error: "아이디는 영어 소문자/숫자/_ 3~20자예요." },
      { status: 400, headers: noStore },
    );

  // 파일 하나만 정확히 읽어요. 목록을 훑지 않아요.
  const u = await getUser(name);
  const user = u?.hasTree ? { username: u.username, nickname: u.nickname } : null;
  return NextResponse.json({ user }, { headers: noStore });
}
