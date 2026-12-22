import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { kakaoReady } from "@/lib/kakao";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ user: null, kakao: kakaoReady() }); // 가입 전 꾸미기: 카카오 가입 버튼을 보여 줄지
  return NextResponse.json({ user: { username: user.username, nickname: user.nickname, hasTree: user.hasTree } });
}
