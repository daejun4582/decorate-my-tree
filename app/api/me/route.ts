import { NextResponse } from "next/server";
import { currentUsername, getUser } from "@/lib/auth";

export async function GET() {
  const name = await currentUsername();
  const user = name ? await getUser(name) : null;
  if (!user) return NextResponse.json({ user: null });
  return NextResponse.json({ user: { username: user.username, nickname: user.nickname, hasTree: user.hasTree } });
}
