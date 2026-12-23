// 데이터 저장소 — 앱의 모든 읽기/쓰기는 이 파일을 거쳐요.
// ─────────────────────────────────────────────────────────────
// DATABASE_URL(Neon Postgres)이 있으면 Postgres를 쓰고,
// 없으면(로컬 개발) lib/store.ts 를 통해 프로젝트의 .data/ 폴더에 JSON으로 저장해요.
// ─────────────────────────────────────────────────────────────
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { MIGRATIONS, SCHEMA, SCHEMA_MARKER } from "./schema";
import { readAll, readJSON, removeJSON, writeJSON } from "./store";
import type { Letter, TreeConfig } from "./types";

export type User = {
  username: string;
  nickname: string;
  salt: string;
  hash: string;
  createdAt: string;
  hasTree: boolean; // 첫 로그인 때 트리를 꾸몄는지
  pwChangedAt?: string | null; // 이보다 먼저 한 로그인은 풀려요 (비밀번호를 바꾼 때. 새 회원은 가입한 때)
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
    const [r] = (await sqlFn!`SELECT to_regclass(${SCHEMA_MARKER}) IS NOT NULL AS ok`) as { ok: boolean }[];
    if (r?.ok) return;
    // 새 DB 이거나 새 표·칼럼이 생겼으면: 스키마(IF NOT EXISTS) + 마이그레이션 전부 실행
    const statements = SCHEMA
      .split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    const run = async () => {
      for (const s of statements) await sqlFn!.query(s);
      for (const m of MIGRATIONS) await sqlFn!.query(m);
    };
    // 배포 직후 서버 여러 대가 동시에 표를 만들면 하나가 실패할 수 있어요 → 잠깐 뒤 한 번 더 (여러 번 실행해도 안전)
    await run().catch(async () => { await new Promise((r) => setTimeout(r, 400)); await run(); });
  })().catch((e) => {
    schemaReady = null; // 실패하면 다음 요청 때 다시 시도
    throw e;
  });
  await schemaReady;
  return sqlFn;
}

type UserRow = { username: string; nickname: string; salt: string; hash: string; has_tree: boolean; created_at: string | Date; pw_changed_at: string | Date | null };
const toUser = (r: UserRow): User => ({
  username: r.username,
  nickname: r.nickname,
  salt: r.salt,
  hash: r.hash,
  hasTree: r.has_tree,
  createdAt: new Date(r.created_at).toISOString(),
  pwChangedAt: r.pw_changed_at ? new Date(r.pw_changed_at).toISOString() : null,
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
    await writeJSON(`users/${u.username}.json`, { ...u, pwChangedAt: u.createdAt });
    return true;
  }
  const sql = await db();
  const rows = await sql`
    INSERT INTO users (username, nickname, salt, hash, has_tree, created_at, pw_changed_at)
    VALUES (${u.username}, ${u.nickname}, ${u.salt}, ${u.hash}, ${u.hasTree}, ${u.createdAt}, ${u.createdAt})
    ON CONFLICT (username) DO NOTHING
    RETURNING username`;
  return rows.length > 0;
}

/** 비밀번호 바꾸기 (본인 변경, 운영자 재설정). 그 전에 한 로그인은 모두 풀려요. 없는 아이디면 null, 있으면 닉네임 */
export async function setUserPassword(username: string, salt: string, hash: string): Promise<string | null> {
  const at = new Date().toISOString();
  if (!usingPostgres) {
    const u = await readJSON<User>(`users/${username}.json`);
    if (!u) return null;
    await writeJSON(`users/${username}.json`, { ...u, salt, hash, pwChangedAt: at });
    return u.nickname;
  }
  const sql = await db();
  const rows = (await sql`UPDATE users SET salt = ${salt}, hash = ${hash}, pw_changed_at = ${at} WHERE username = ${username} RETURNING nickname`) as { nickname: string }[];
  return rows[0]?.nickname ?? null;
}

/** 회원 탈퇴: 계정·트리·받은 편지·친구 목록·말랑이·카카오 연결을 모두 지워요. 남에게 써 준 편지는 글만 남고 아이디 기록은 지워요 */
export async function deleteUser(username: string): Promise<void> {
  if (!usingPostgres) {
    for (const l of await readAll<Letter>(`letters/${username}/`)) await removeJSON(`letters/${username}/${l.id}.json`);
    for (const k of await readAll<KakaoLink>("kakao/")) if (k.username === username) await removeJSON(`kakao/${k.kakaoId}.json`);
    for (const d of ["trees", "friends", "malang", "users"]) await removeJSON(`${d}/${username}.json`);
    return;
  }
  const sql = await db();
  await sql.transaction([
    sql`UPDATE letters SET from_user = NULL WHERE from_user = ${username}`,
    sql`UPDATE malang SET referred_by = NULL WHERE referred_by = ${username}`,
    sql`DELETE FROM users WHERE username = ${username}`, // 나머지 표는 ON DELETE CASCADE 로 같이 지워져요
  ]);
}

// ── 카카오 로그인 연결 ────────────────────────────────────────
type KakaoLink = { kakaoId: string; username: string };

/** 이 카카오 계정에 연결된 우리 아이디 */
export async function userByKakao(kakaoId: string): Promise<string | null> {
  if (!usingPostgres) return (await readJSON<KakaoLink>(`kakao/${kakaoId}.json`))?.username ?? null;
  const sql = await db();
  const rows = (await sql`SELECT username FROM kakao WHERE kakao_id = ${kakaoId}`) as { username: string }[];
  return rows[0]?.username ?? null;
}

export async function hasKakao(username: string): Promise<boolean> {
  if (!usingPostgres) return (await readAll<KakaoLink>("kakao/")).some((k) => k.username === username);
  const sql = await db();
  return (await sql`SELECT 1 FROM kakao WHERE username = ${username}`).length > 0;
}

/** 연결하기. 이 카카오나 이 아이디가 이미 다른 데 연결돼 있으면 false */
export async function linkKakao(kakaoId: string, username: string): Promise<boolean> {
  if (!usingPostgres) {
    const all = await readAll<KakaoLink>("kakao/");
    const same = all.find((k) => k.kakaoId === kakaoId || k.username === username);
    if (same) return same.kakaoId === kakaoId && same.username === username;
    await writeJSON(`kakao/${kakaoId}.json`, { kakaoId, username });
    return true;
  }
  const sql = await db();
  await sql`INSERT INTO kakao (kakao_id, username) VALUES (${kakaoId}, ${username}) ON CONFLICT DO NOTHING`;
  return (await userByKakao(kakaoId)) === username;
}

/** 카카오로 가입: 회원과 연결을 한 번에 만들어요 (하나라도 겹치면 아무것도 안 만들어요) */
export async function createKakaoUser(u: User, kakaoId: string): Promise<"ok" | "username" | "kakao"> {
  if (await userByKakao(kakaoId)) return "kakao";
  if (!usingPostgres) {
    if (!(await createUser(u))) return "username";
    await linkKakao(kakaoId, u.username);
    return "ok";
  }
  const sql = await db();
  try {
    await sql.transaction([
      sql`INSERT INTO users (username, nickname, salt, hash, has_tree, created_at, pw_changed_at)
          VALUES (${u.username}, ${u.nickname}, ${u.salt}, ${u.hash}, ${u.hasTree}, ${u.createdAt}, ${u.createdAt})`,
      sql`INSERT INTO kakao (kakao_id, username) VALUES (${kakaoId}, ${u.username})`,
    ]);
    return "ok";
  } catch (e) {
    const err = e as { code?: string; constraint?: string };
    if (err.code !== "23505") throw e; // 23505 = 이미 있는 값
    return err.constraint?.startsWith("kakao") ? "kakao" : "username";
  }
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

export async function addLetter(owner: string, l: Letter, fromUser?: string | null): Promise<void> {
  if (!usingPostgres) return writeJSON(`letters/${owner}/${l.id}.json`, { ...l, fromUser: fromUser ?? undefined });
  const sql = await db();
  await sql`
    INSERT INTO letters (id, owner, from_name, memo, paper, ornament, size, from_user, created_at)
    VALUES (${l.id}, ${owner}, ${l.from}, ${l.memo}, ${l.paper}, ${l.ornament}, ${l.size ?? 1}, ${fromUser ?? null}, ${l.createdAt})
    ON CONFLICT (id) DO NOTHING`;
}

/** 받은 편지 지우기 (트리 주인만 — 확인은 API 에서). 지웠으면 true */
export async function deleteLetter(owner: string, id: string): Promise<boolean> {
  if (!usingPostgres) {
    if (!(await readJSON(`letters/${owner}/${id}.json`))) return false;
    await removeJSON(`letters/${owner}/${id}.json`);
    return true;
  }
  const sql = await db();
  return (await sql`DELETE FROM letters WHERE owner = ${owner} AND id = ${id} RETURNING id`).length > 0;
}

// ── 친구 목록 (나만 볼 수 있어요) ─────────────────────────────
export type Friend = { username: string; nickname: string; saved: boolean; wrote: boolean; hasTree: boolean };
type FriendRec = { friend: string; saved: boolean; wrote: boolean; createdAt: string };

/** 친구 추가 / 편지 써 준 기록. saved·wrote 는 한 번 true 가 되면 유지돼요 */
export async function markFriend(owner: string, friend: string, flag: "saved" | "wrote"): Promise<void> {
  if (owner === friend) return;
  if (!usingPostgres) {
    const list = (await readJSON<FriendRec[]>(`friends/${owner}.json`)) ?? [];
    const f = list.find((x) => x.friend === friend);
    if (f) f[flag] = true;
    else list.push({ friend, saved: flag === "saved", wrote: flag === "wrote", createdAt: new Date().toISOString() });
    return writeJSON(`friends/${owner}.json`, list);
  }
  const sql = await db();
  const saved = flag === "saved", wrote = flag === "wrote";
  await sql`
    INSERT INTO friends (owner, friend, saved, wrote) VALUES (${owner}, ${friend}, ${saved}, ${wrote})
    ON CONFLICT (owner, friend) DO UPDATE SET saved = friends.saved OR EXCLUDED.saved, wrote = friends.wrote OR EXCLUDED.wrote`;
}

// ── 답장: 편지마다 적어 둬요 (ask 받고 싶대요 → done 답장했어요). 빈칸이면 누가 썼는지 주인에게 알리지 않아요 ──
type SavedLetter = Letter & { fromUser?: string; reply?: "ask" | "done" | "no" };
const byNew = (a: Letter, b: Letter) => b.createdAt.localeCompare(a.createdAt);

/** 답장 받고 싶어요: 내가(from) 그 친구(owner)에게 가장 최근에 쓴 편지에 표시해요. 편지가 없으면 false */
export async function askReply(from: string, owner: string): Promise<boolean> {
  if (from === owner) return false;
  if (!usingPostgres) {
    const l = (await readAll<SavedLetter>(`letters/${owner}/`)).filter((x) => x.fromUser === from).sort(byNew)[0];
    if (!l) return false;
    await writeJSON(`letters/${owner}/${l.id}.json`, { ...l, reply: "ask" });
    return true;
  }
  const sql = await db();
  return (await sql`
    UPDATE letters SET reply = 'ask'
    WHERE id = (SELECT id FROM letters WHERE owner = ${owner} AND from_user = ${from} ORDER BY created_at DESC LIMIT 1) RETURNING id`).length > 0;
}

/** 부탁 정리: 답장했으면 done, 답장은 안 쓰기로 했으면 null */
export async function settleReply(me: string, from: string, to: "done" | null): Promise<void> {
  if (!usingPostgres) {
    for (const l of await readAll<SavedLetter>(`letters/${me}/`))
      if (l.fromUser === from && l.reply === "ask") await writeJSON(`letters/${me}/${l.id}.json`, { ...l, reply: to ?? undefined });
    return;
  }
  const sql = await db();
  await sql`UPDATE letters SET reply = ${to} WHERE owner = ${me} AND from_user = ${from} AND reply = 'ask'`;
}

export type ReplyAsk = { username: string; nickname: string; letterId: string };
/** 받은 편지 중 waiting = 내 답장을 기다리는 친구 (트리가 있는 사람만, 한 사람에 하나) / done = 답장한 편지
 *  maybe = 로그인 없이 쓴 편지인데 이름이 회원 닉네임과 똑같은 것 (그 닉네임이 딱 한 명일 때만). 확실하지 않아서 주인이 '맞아요'를 눌러야 이어요 */
export async function listReplies(me: string): Promise<{ waiting: ReplyAsk[]; done: ReplyAsk[]; maybe: ReplyAsk[] }> {
  let same: ReplyAsk[] = [];
  let rows: (ReplyAsk & { reply: string; hasTree: boolean })[] = []; // 최근 편지부터
  if (!usingPostgres) {
    for (const l of (await readAll<SavedLetter>(`letters/${me}/`)).filter((x) => x.reply && x.fromUser).sort(byNew)) {
      const u = await readJSON<User>(`users/${l.fromUser}.json`);
      if (u) rows.push({ username: u.username, nickname: u.nickname, letterId: l.id, reply: l.reply!, hasTree: u.hasTree });
    }
    const users = await readAll<User>("users/");
    for (const l of (await readAll<SavedLetter>(`letters/${me}/`)).filter((x) => !x.reply && !x.fromUser).sort(byNew)) {
      const us = users.filter((u) => u.nickname === l.from), u = us[0];
      if (us.length !== 1 || u.username === me || !u.hasTree) continue;
      if ((await readAll<SavedLetter>(`letters/${u.username}/`)).some((b) => b.fromUser === me && b.createdAt > l.createdAt)) continue;
      same.push({ username: u.username, nickname: u.nickname, letterId: l.id });
    }
  } else {
    const sql = await db();
    const [a, b] = await Promise.all([sql`
      SELECT u.username, u.nickname, u.has_tree AS "hasTree", l.id AS "letterId", l.reply
      FROM letters l JOIN users u ON u.username = l.from_user
      WHERE l.owner = ${me} AND l.reply IS NOT NULL
      ORDER BY l.created_at DESC LIMIT 300`, sql`
      SELECT u.username, u.nickname, l.id AS "letterId"
      FROM letters l JOIN users u ON u.nickname = l.from_name
      WHERE l.owner = ${me} AND l.from_user IS NULL AND l.reply IS NULL AND u.username <> ${me} AND u.has_tree
        AND NOT EXISTS (SELECT 1 FROM users x WHERE x.nickname = u.nickname AND x.username <> u.username)
        AND NOT EXISTS (SELECT 1 FROM letters b WHERE b.owner = u.username AND b.from_user = ${me} AND b.created_at > l.created_at)
      ORDER BY l.created_at DESC LIMIT 300`]);
    rows = a as typeof rows; same = b as ReplyAsk[];
  }
  const seen = new Set<string>();
  const slim = ({ username, nickname, letterId }: ReplyAsk) => ({ username, nickname, letterId });
  const once = (r: ReplyAsk) => !seen.has(r.username) && !!seen.add(r.username);
  const waiting = rows.filter((r) => r.reply === "ask" && r.hasTree && once(r)).reverse().map(slim); // 먼저 부탁한 사람부터
  return { waiting, done: rows.filter((r) => r.reply === "done").map(slim), maybe: same.filter(once).map(slim) };
}

/** 내가 답장을 부탁한 트리 주인들 (내 트리가 없으면 아직 주인에게 안 보여요 → 트리를 만들라고 알려 줘요) */
export async function myAsks(me: string): Promise<string[]> {
  if (!usingPostgres) {
    const owners: string[] = [];
    for (const u of await readAll<User>("users/"))
      if ((await readAll<SavedLetter>(`letters/${u.username}/`)).some((l) => l.fromUser === me && l.reply === "ask")) owners.push(u.nickname);
    return owners;
  }
  const sql = await db();
  return ((await sql`SELECT u.nickname, max(l.created_at) t FROM letters l JOIN users u ON u.username = l.owner
    WHERE l.from_user = ${me} AND l.reply = 'ask' GROUP BY u.nickname ORDER BY t DESC LIMIT 20`) as { nickname: string }[]).map((r) => r.nickname);
}

/** 이름이 같은 회원이 그 친구가 맞는지 주인이 골랐어요. 맞으면 그 사람 편지로 잇고, 아니면 다시 안 물어봐요 */
export async function settleMatch(me: string, username: string, yes: boolean): Promise<boolean> {
  const m = (await listReplies(me)).maybe.find((x) => x.username === username);
  if (!m) return false;
  if (!usingPostgres) {
    for (const l of await readAll<SavedLetter>(`letters/${me}/`))
      if (!l.fromUser && !l.reply && l.from === m.nickname) await writeJSON(`letters/${me}/${l.id}.json`, { ...l, ...(yes ? { fromUser: username, reply: "ask" } : { reply: "no" }) });
    return true;
  }
  const sql = await db();
  await sql`
    UPDATE letters SET from_user = ${yes ? username : null}, reply = ${yes ? "ask" : "no"}
    WHERE owner = ${me} AND from_user IS NULL AND reply IS NULL AND from_name = ${m.nickname}`;
  return true;
}

/** 로그인 안 하고 쓴 편지를 방금 가입한 사람의 편지로 이어요 */
export async function claimLetter(owner: string, id: string, user: string): Promise<void> {
  if (!usingPostgres) {
    const l = await readJSON<SavedLetter>(`letters/${owner}/${id}.json`);
    if (l && !l.fromUser) await writeJSON(`letters/${owner}/${id}.json`, { ...l, fromUser: user });
    return;
  }
  const sql = await db();
  await sql`UPDATE letters SET from_user = ${user} WHERE id = ${id} AND owner = ${owner} AND from_user IS NULL`;
}

/** ⭐ 친구 빼기 (편지 써 준 기록은 남아요) */
export async function unsaveFriend(owner: string, friend: string): Promise<void> {
  if (!usingPostgres) {
    const list = (await readJSON<FriendRec[]>(`friends/${owner}.json`)) ?? [];
    const f = list.find((x) => x.friend === friend);
    if (f) f.saved = false;
    return writeJSON(`friends/${owner}.json`, list.filter((x) => x.saved || x.wrote));
  }
  const sql = await db();
  await sql`UPDATE friends SET saved = false WHERE owner = ${owner} AND friend = ${friend}`;
  await sql`DELETE FROM friends WHERE owner = ${owner} AND friend = ${friend} AND NOT saved AND NOT wrote`;
}

export async function listFriends(owner: string): Promise<Friend[]> {
  if (!usingPostgres) {
    const list = (await readJSON<FriendRec[]>(`friends/${owner}.json`)) ?? [];
    const out: Friend[] = [];
    for (const f of list) {
      const u = await readJSON<User>(`users/${f.friend}.json`);
      if (u) out.push({ username: u.username, nickname: u.nickname, saved: f.saved, wrote: f.wrote, hasTree: u.hasTree });
    }
    return out.sort((a, b) => Number(b.saved) - Number(a.saved) || a.nickname.localeCompare(b.nickname, "ko"));
  }
  const sql = await db();
  const rows = (await sql`
    SELECT u.username, u.nickname, u.has_tree, f.saved, f.wrote
    FROM friends f JOIN users u ON u.username = f.friend
    WHERE f.owner = ${owner}
    ORDER BY f.saved DESC, u.nickname`) as { username: string; nickname: string; has_tree: boolean; saved: boolean; wrote: boolean }[];
  return rows.map((r) => ({ username: r.username, nickname: r.nickname, saved: r.saved, wrote: r.wrote, hasTree: r.has_tree }));
}

// ── 말랑 친구 (내 비서) + 미션 ────────────────────────────────
export type MalangRec = { friend: string; acc: string; shared: boolean; squish: number; referredBy: string | null };
const MALANG_DEFAULT: MalangRec = { friend: "mochi", acc: "plain", shared: false, squish: 0, referredBy: null };

export async function getMalang(username: string): Promise<MalangRec> {
  if (!usingPostgres) return { ...MALANG_DEFAULT, ...((await readJSON<Partial<MalangRec>>(`malang/${username}.json`)) ?? {}) };
  const sql = await db();
  const rows = (await sql`SELECT friend, acc, shared, squish, referred_by FROM malang WHERE username = ${username}`) as {
    friend: string; acc: string; shared: boolean; squish: number; referred_by: string | null;
  }[];
  const r = rows[0];
  return r ? { friend: r.friend, acc: r.acc, shared: r.shared, squish: r.squish, referredBy: r.referred_by } : { ...MALANG_DEFAULT };
}

/** 말랑 기록 바꾸기. squishAdd 는 더할 횟수, shared 는 한 번 true 면 유지 */
export async function updateMalang(
  username: string,
  p: { friend?: string; acc?: string; shared?: boolean; squishAdd?: number; referredBy?: string },
): Promise<MalangRec> {
  if (!usingPostgres) {
    const cur = await getMalang(username);
    const next: MalangRec = {
      friend: p.friend ?? cur.friend,
      acc: p.acc ?? cur.acc,
      shared: cur.shared || !!p.shared,
      squish: cur.squish + Math.max(0, p.squishAdd ?? 0),
      referredBy: cur.referredBy ?? p.referredBy ?? null,
    };
    await writeJSON(`malang/${username}.json`, next);
    return next;
  }
  const sql = await db();
  const rows = (await sql`
    INSERT INTO malang (username, friend, acc, shared, squish, referred_by)
    VALUES (${username}, ${p.friend ?? "mochi"}, ${p.acc ?? "plain"}, ${!!p.shared}, ${Math.max(0, p.squishAdd ?? 0)}, ${p.referredBy ?? null})
    ON CONFLICT (username) DO UPDATE SET
      friend = COALESCE(${p.friend ?? null}, malang.friend),
      acc = COALESCE(${p.acc ?? null}, malang.acc),
      shared = malang.shared OR EXCLUDED.shared,
      squish = malang.squish + EXCLUDED.squish,
      referred_by = COALESCE(malang.referred_by, EXCLUDED.referred_by)
    RETURNING friend, acc, shared, squish, referred_by`) as { friend: string; acc: string; shared: boolean; squish: number; referred_by: string | null }[];
  const r = rows[0];
  return { friend: r.friend, acc: r.acc, shared: r.shared, squish: r.squish, referredBy: r.referred_by };
}

/** 미션 숫자: 편지 써 준 친구 수 / 받은 편지 수 / ⭐ 저장한 친구 수 / 내 링크로 가입한 사람 수 */
export async function malangCounts(username: string): Promise<{ wrote: number; received: number; saved: number; invited: number }> {
  if (!usingPostgres) {
    const friends = (await readJSON<FriendRec[]>(`friends/${username}.json`)) ?? [];
    const letters = await readAll<Letter & { fromUser?: string }>(`letters/${username}/`);
    const all = await readAll<MalangRec & { username?: string }>("malang/");
    return {
      wrote: friends.filter((f) => f.wrote).length,
      received: letters.filter((l) => l.fromUser !== username).length,
      saved: friends.filter((f) => f.saved).length,
      invited: all.filter((m) => m.referredBy === username).length,
    };
  }
  const sql = await db();
  const [r] = (await sql`
    SELECT
      (SELECT count(*) FROM friends WHERE owner = ${username} AND wrote)::int AS wrote,
      (SELECT count(*) FROM letters WHERE owner = ${username} AND from_user IS DISTINCT FROM ${username})::int AS received,
      (SELECT count(*) FROM friends WHERE owner = ${username} AND saved)::int AS saved,
      (SELECT count(*) FROM malang WHERE referred_by = ${username})::int AS invited`) as { wrote: number; received: number; saved: number; invited: number }[];
  return r;
}

// ── 운영자 현황판 (숫자만) ────────────────────────────────────
export type AdminStats = {
  users: number; trees: number; letters: number; treesWithLetters: number; shared: number; invited: number;
  invitedToday: number;
  visit: Record<string, number>; // 최근 7일 관심·체류시간 (lib/visitKeys.ts)
  link: Record<StatKey, { total: number; today: number }>; // 링크 보내기·열기·편지 횟수
  days: { day: string; users: number; letters: number; share: number; open: number; visit: number }[]; // 최근 7일, 오늘부터 (한국 시간)
};

/** 링크 공유 횟수: share 보내기 / open 친구가 링크 열기 / letter 그 링크로 와서 편지 쓰기 */
export const STAT_KEYS = ["share", "open", "letter"] as const;
export type StatKey = (typeof STAT_KEYS)[number];
type StatRow = { day: string; key: string; n: number };
const kstDay = (t = Date.now()) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);

/** 오늘 숫자에 더하기 (한 번에 여러 개) */
export async function bumpStats(add: Record<string, number>): Promise<void> {
  const day = kstDay();
  if (!usingPostgres) {
    for (const [key, n] of Object.entries(add)) {
      const f = `stats/${day}_${key.replace(":", "-")}.json`;
      await writeJSON(f, { day, key, n: ((await readJSON<StatRow>(f))?.n ?? 0) + n });
    }
    return;
  }
  const sql = await db();
  // 이름 순서대로 넣어요 (동시에 여러 명이 올려도 서로 막히지 않게)
  const keys = Object.keys(add).sort();
  await sql`
    INSERT INTO stats (day, key, n) SELECT ${day}::date, k, v FROM unnest(${keys}::text[], ${keys.map((k) => add[k])}::int[]) AS t(k, v) ORDER BY k
    ON CONFLICT (day, key) DO UPDATE SET n = stats.n + EXCLUDED.n`;
}
/** 최근 7일 관심·체류시간 합계 */
const visitStats = (rows: StatRow[], from: string) => {
  const out: Record<string, number> = {};
  for (const r of rows) if (r.day >= from) out[r.key] = (out[r.key] ?? 0) + r.n;
  return out;
};
/** 그날의 공유·링크 열기·방문 횟수 */
const dayStats = (rows: StatRow[], day: string) => {
  const g = (k: string) => rows.find((r) => r.day === day && r.key === k)?.n ?? 0;
  return { share: g("share"), open: g("open"), visit: g("visit") };
};
const linkStats = (rows: StatRow[]) => Object.fromEntries(STAT_KEYS.map((k) => {
  const mine = rows.filter((r) => r.key === k);
  return [k, { total: mine.reduce((a, r) => a + r.n, 0), today: mine.find((r) => r.day === kstDay())?.n ?? 0 }];
})) as AdminStats["link"];

export async function adminStats(): Promise<AdminStats> {
  const days = Array.from({ length: 7 }, (_, i) => kstDay(Date.now() - i * 864e5));
  if (!usingPostgres) {
    const users = await readAll<User>("users/"), malang = await readAll<MalangRec>("malang/");
    const byTree = await Promise.all(users.map((u) => readAll<Letter>(`letters/${u.username}/`)));
    const letters = byTree.flat(), on = (l: { createdAt: string }[], day: string) => l.filter((x) => kstDay(Date.parse(x.createdAt)) === day).length;
    const st = await readAll<StatRow>("stats/");
    return {
      users: users.length, trees: users.filter((u) => u.hasTree).length, letters: letters.length,
      treesWithLetters: byTree.filter((l) => l.length).length,
      shared: malang.filter((m) => m.shared).length, invited: malang.filter((m) => m.referredBy).length,
      invitedToday: (await Promise.all(users.filter((u) => kstDay(Date.parse(u.createdAt)) === days[0]).map((u) => readJSON<MalangRec>(`malang/${u.username}.json`)))).filter((m) => m?.referredBy).length,
      link: linkStats(st), visit: visitStats(st, days[6]),
      days: days.map((day) => ({ day, users: on(users, day), letters: on(letters, day), ...dayStats(st, day) })),
    };
  }
  const sql = await db();
  const from = `${days[6]}T00:00:00+09:00`;
  const today = `${days[0]}T00:00:00+09:00`;
  const [[t], u, l, st] = await Promise.all([
    sql`SELECT
      (SELECT count(*) FROM users)::int AS users,
      (SELECT count(*) FROM users WHERE has_tree)::int AS trees,
      (SELECT count(*) FROM letters)::int AS letters,
      (SELECT count(DISTINCT owner) FROM letters)::int AS "treesWithLetters",
      (SELECT count(*) FROM malang WHERE shared)::int AS shared,
      (SELECT count(*) FROM malang WHERE referred_by IS NOT NULL)::int AS invited,
      (SELECT count(*) FROM malang m JOIN users x ON x.username = m.username WHERE m.referred_by IS NOT NULL AND x.created_at >= ${today}::timestamptz)::int AS "invitedToday"`,
    sql`SELECT to_char(created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS day, count(*)::int AS n FROM users WHERE created_at >= ${from}::timestamptz GROUP BY 1`,
    sql`SELECT to_char(created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS day, count(*)::int AS n FROM letters WHERE created_at >= ${from}::timestamptz GROUP BY 1`,
    sql`SELECT to_char(day, 'YYYY-MM-DD') AS day, key, n FROM stats`,
  ]) as [Omit<AdminStats, "days" | "link" | "visit">[], { day: string; n: number }[], { day: string; n: number }[], StatRow[]];
  const n = (rows: { day: string; n: number }[], day: string) => rows.find((r) => r.day === day)?.n ?? 0;
  return { ...t, link: linkStats(st), visit: visitStats(st, days[6]), days: days.map((day) => ({ day, users: n(u, day), letters: n(l, day), ...dayStats(st, day) })) };
}
