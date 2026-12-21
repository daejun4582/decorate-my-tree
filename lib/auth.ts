// 아주 간단한 로그인: 아이디 + 비밀번호(scrypt 해시) + 서명된 쿠키
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "crypto";
import { cookies } from "next/headers";
import { getUser as dbGetUser, type User } from "./db";

export type { User } from "./db";

const COOKIE = "tree_session";

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

/**
 * 쿠키 서명 키. 소스에 적힌 기본값은 없어요 (누구나 읽을 수 있는 키로는 쿠키를 위조할 수 있으니까요).
 * - 배포(production): SESSION_SECRET 이 없거나 32자보다 짧으면 에러로 멈춰요.
 * - 로컬 개발: 없으면 서버를 켤 때마다 새 랜덤 키를 만들어요 (서버를 껐다 켜면 다시 로그인).
 * 빌드할 때는 필요 없도록, 실제로 서명할 때 확인해요.
 */
const g = globalThis as { __devSessionSecret?: string };
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production")
    throw new Error("SESSION_SECRET 환경 변수를 32자 이상으로 설정하세요 (openssl rand -hex 32)");
  if (s) throw new Error("SESSION_SECRET 이 너무 짧아요. 32자 이상으로 바꾸거나 지워주세요 (openssl rand -hex 32)");
  if (!g.__devSessionSecret) {
    g.__devSessionSecret = randomBytes(32).toString("hex");
    console.warn("[auth] SESSION_SECRET 이 없어서 임시 랜덤 키를 써요. 서버를 다시 켜면 로그인이 풀려요.");
  }
  return g.__devSessionSecret;
}

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(password, salt, 32).toString("hex") };
}

export function checkPassword(user: User, password: string) {
  if (!user.hash) return false; // 카카오로만 가입해서 비밀번호가 없어요
  const { hash } = hashPassword(password, user.salt);
  return timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(user.hash, "hex"));
}

/** 새 비밀번호로 쓸 수 있는지 (안 되면 이유) */
export const passwordProblem = (pw: string) => (pw.length < 4 ? "비밀번호는 4자 이상!" : pw.length > 200 ? "비밀번호가 너무 길어요." : null);

/** 아이디 형식이 아니면 저장소를 아예 읽지 않아요 (../ 같은 경로 조작 차단) */
export const getUser = async (username: string): Promise<User | null> =>
  USERNAME_RE.test(username) ? dbGetUser(username) : null;

/** 서명 키가 준비됐는지 미리 확인 (가입 정보를 저장하기 전에 불러요) */
export const assertSessionReady = () => void secret();

function sign(v: string) {
  return createHmac("sha256", secret()).update(v).digest("base64url");
}

// ── 잠깐 쓰는 쿠키 (카카오에 다녀오는 동안 기억할 것) ──
// 이름과 끝나는 시각까지 같이 서명해서, 다른 용도로 돌려쓰거나 고칠 수 없어요
export async function setTicket(name: string, data: Record<string, string>, minutes: number) {
  const body = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + minutes * 60_000 })).toString("base64url");
  (await cookies()).set(name, `${body}.${sign(`ticket:${name}:${body}`)}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: minutes * 60,
  });
}
export async function readTicket(name: string): Promise<Record<string, string> | null> {
  const [body, sig] = ((await cookies()).get(name)?.value ?? "").split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(`ticket:${name}:${body}`));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const { exp, ...data } = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  return exp > Date.now() ? data : null;
}
export async function clearTicket(name: string) {
  (await cookies()).delete(name);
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
  if (i < 0 || !USERNAME_RE.test(name)) return null;
  const expected = sign(name);
  if (sig.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? name : null;
}

/** 운영자 아이디들 — 환경 변수 ADMIN_USERS="아이디1,아이디2" (없으면 운영자 없음) */
export function isAdmin(username: string | null): boolean {
  if (!username) return false;
  return (process.env.ADMIN_USERS ?? "").split(",").map((u) => u.trim().toLowerCase()).filter(Boolean).includes(username);
}
