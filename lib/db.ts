// 데이터 저장소 — 앱의 모든 읽기/쓰기는 이 파일을 거쳐요.
// ─────────────────────────────────────────────────────────────
// DATABASE_URL(Neon Postgres)이 있으면 Postgres를 쓰고,
// 없으면(로컬 개발) lib/store.ts 를 통해 프로젝트의 .data/ 폴더에 JSON으로 저장해요.
// ─────────────────────────────────────────────────────────────
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { MIGRATIONS, SCHEMA } from "./schema";
import { readAll, readJSON, writeJSON } from "./store";
import type { Letter, TreeConfig } from "./types";

export type User = {
  username: string;
  nickname: string;
  salt: string;
  hash: string;
  createdAt: string;
  hasTree: boolean; // 첫 로그인 때 트리를 꾸몄는지
};

const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;
export const usingPostgres = !!DB_URL;

let sqlFn: NeonQueryFunction<false, false> | null = null;
let schemaReady: Promise<void> | null = null;

/** Postgres 연결 + 처음 한 번 테이블 만들기 */
async function db() {
  sqlFn ??= neon(DB_URL!);
  schemaReady ??= (async () => {
    // 테이블이 이미 다 있으면 쿼리 1번으로 끝 (서버가 새로 켜질 때마다 4번씩 하지 않게)
    const [r] = (await sqlFn!`
      SELECT to_regclass('public.letters') IS NOT NULL AS ok,
             EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'letters' AND column_name = 'size') AS has_size`) as {
      ok: boolean;
      has_size: boolean;
    }[];
    if (r?.ok && r.has_size) return;
    if (r?.ok) {
      for (const m of MIGRATIONS) await sqlFn!.query(m);
      return;
    }
    const statements = SCHEMA
      .split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const s of statements) await sqlFn!.query(s);
  })().catch((e) => {
    schemaReady = null; // 실패하면 다음 요청 때 다시 시도
    throw e;
  });
  await schemaReady;
  return sqlFn;
}

type UserRow = { username: string; nickname: string; salt: string; hash: string; has_tree: boolean; created_at: string | Date };
const toUser = (r: UserRow): User => ({
  username: r.username,
  nickname: r.nickname,
  salt: r.salt,
  hash: r.hash,
  hasTree: r.has_tree,
  createdAt: new Date(r.created_at).toISOString(),
});

type LetterRow = { id: string; from_name: string; memo: string; paper: string; ornament: string; size: number | null; created_at: string | Date };
const toLetter = (r: LetterRow): Letter => ({
  id: r.id,
  from: r.from_name,
  memo: r.memo,
  paper: r.paper,
  ornament: r.ornament,
  size: r.size ?? 1,
  createdAt: new Date(r.created_at).toISOString(),
});

// ── 회원 ─────────────────────────────────────────────────────
export async function getUser(username: string): Promise<User | null> {
  if (!usingPostgres) return readJSON<User>(`users/${username}.json`);
  const sql = await db();
  const rows = (await sql`SELECT * FROM users WHERE username = ${username}`) as UserRow[];
  return rows[0] ? toUser(rows[0]) : null;
}

/** 새 회원 만들기. 이미 있는 아이디면 false */
export async function createUser(u: User): Promise<boolean> {
  if (!usingPostgres) {
    if (await readJSON(`users/${u.username}.json`)) return false;
    await writeJSON(`users/${u.username}.json`, u);
    return true;
  }
  const sql = await db();
  const rows = await sql`
    INSERT INTO users (username, nickname, salt, hash, has_tree, created_at)
    VALUES (${u.username}, ${u.nickname}, ${u.salt}, ${u.hash}, ${u.hasTree}, ${u.createdAt})
    ON CONFLICT (username) DO NOTHING
    RETURNING username`;
  return rows.length > 0;
}

/** 트리를 만든 친구 목록 (이름순) */
export async function listUsersWithTree(): Promise<{ username: string; nickname: string }[]> {
  if (!usingPostgres) {
    return (await readAll<User>("users/"))
      .filter((u) => u.hasTree)
      .map((u) => ({ username: u.username, nickname: u.nickname }))
      .sort((a, b) => a.nickname.localeCompare(b.nickname, "ko"));
  }
  const sql = await db();
  const rows = (await sql`SELECT username, nickname FROM users WHERE has_tree ORDER BY nickname`) as {
    username: string;
    nickname: string;
  }[];
  return rows.sort((a, b) => a.nickname.localeCompare(b.nickname, "ko"));
}

// ── 트리 ─────────────────────────────────────────────────────
export async function getTree(username: string): Promise<TreeConfig | null> {
  if (!usingPostgres) return readJSON<TreeConfig>(`trees/${username}.json`);
  const sql = await db();
  const rows = (await sql`SELECT config FROM trees WHERE username = ${username}`) as { config: TreeConfig }[];
  return rows[0]?.config ?? null;
}

/** 트리 저장 + "트리 있음" 표시 */
export async function saveTree(username: string, tree: TreeConfig): Promise<void> {
  if (!usingPostgres) {
    await writeJSON(`trees/${username}.json`, tree);
    const u = await readJSON<User>(`users/${username}.json`);
    if (u && !u.hasTree) await writeJSON(`users/${username}.json`, { ...u, hasTree: true });
    return;
  }
  const sql = await db();
  await sql`
    INSERT INTO trees (username, config, updated_at) VALUES (${username}, ${JSON.stringify(tree)}::jsonb, now())
    ON CONFLICT (username) DO UPDATE SET config = EXCLUDED.config, updated_at = now()`;
  await sql`UPDATE users SET has_tree = true WHERE username = ${username} AND NOT has_tree`;
}

// ── 편지 ─────────────────────────────────────────────────────
/** 트리 주인이 받은 편지 (오래된 순) */
export async function listLetters(owner: string): Promise<Letter[]> {
  if (!usingPostgres) {
    return (await readAll<Letter>(`letters/${owner}/`)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  const sql = await db();
  const rows = (await sql`SELECT * FROM letters WHERE owner = ${owner} ORDER BY created_at, id`) as LetterRow[];
  return rows.map(toLetter);
}

export async function addLetter(owner: string, l: Letter): Promise<void> {
  if (!usingPostgres) return writeJSON(`letters/${owner}/${l.id}.json`, l);
  const sql = await db();
  await sql`
    INSERT INTO letters (id, owner, from_name, memo, paper, ornament, size, created_at)
    VALUES (${l.id}, ${owner}, ${l.from}, ${l.memo}, ${l.paper}, ${l.ornament}, ${l.size ?? 1}, ${l.createdAt})
    ON CONFLICT (id) DO NOTHING`;
}
