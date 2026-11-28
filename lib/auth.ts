// 아주 간단한 로그인: 아이디 + 비밀번호(scrypt 해시) + 서명된 쿠키
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "crypto";
import { cookies } from "next/headers";
import { readJSON, writeJSON } from "./store";

export type User = {
  username: string;
  nickname: string;
  salt: string;
  hash: string;
  createdAt: string;
  hasTree: boolean; // 첫 로그인 때 트리를 꾸몄는지
};

const COOKIE = "tree_session";
const SECRET = process.env.SESSION_SECRET || "dev-only-secret-change-me";

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(password, salt, 32).toString("hex") };
}

export function checkPassword(user: User, password: string) {
  const { hash } = hashPassword(password, user.salt);
  return timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(user.hash, "hex"));
}

export const getUser = (username: string) => readJSON<User>(`users/${username}.json`);
export const saveUser = (u: User) => writeJSON(`users/${u.username}.json`, u);

function sign(v: string) {
  return createHmac("sha256", SECRET).update(v).digest("base64url");
}

export async function setSession(username: string) {
  const jar = await cookies();
  jar.set(COOKIE, `${username}.${sign(username)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

/** 로그인한 사용자 아이디 (없으면 null) */
export async function currentUsername(): Promise<string | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const i = raw.lastIndexOf(".");
  const name = raw.slice(0, i);
  const sig = raw.slice(i + 1);
  const expected = sign(name);
  if (sig.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? name : null;
}
