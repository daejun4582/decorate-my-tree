// Vercel Blob(옛 저장소) → Neon Postgres 로 학생 데이터 옮기기
// ─────────────────────────────────────────────────────────────
// 사용법:
//   vercel env pull .env.migrate --environment=production --yes
//   node scripts/migrate-blob-to-postgres.mjs .env.migrate          ← 미리보기 (DB에 안 씀)
//   node scripts/migrate-blob-to-postgres.mjs .env.migrate --write  ← 실제로 옮기기
//   rm .env.migrate
//
// 여러 번 실행해도 안전해요: 이미 있는 회원/편지는 건너뛰고, 트리는 Postgres에 없을 때만 넣어요.
// ─────────────────────────────────────────────────────────────
import { readFileSync } from "fs";
import path from "path";
import { list, get } from "@vercel/blob";
import { neon } from "@neondatabase/serverless";

const [envFile, flag] = process.argv.slice(2);
const WRITE = flag === "--write";
if (!envFile) {
  console.error("사용법: node scripts/migrate-blob-to-postgres.mjs <env 파일> [--write]");
  process.exit(1);
}

// .env 파일 읽기 (값은 화면에 출력하지 않아요)
for (const line of readFileSync(envFile, "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
}
const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("BLOB_READ_WRITE_TOKEN 이 없어요");
if (!DB_URL) throw new Error("DATABASE_URL 이 없어요 (Neon을 프로젝트에 연결했나요?)");
const access = process.env.BLOB_ACCESS === "public" ? "public" : "private";

// ── Blob 전부 읽기 ───────────────────────────────────────────
async function listAll(prefix) {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    out.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}
async function readBlob(pathname) {
  const res = await get(pathname, { access, useCache: false });
  return res?.stream ? new Response(res.stream).json() : null;
}
async function readMany(blobs) {
  const out = [];
  for (let i = 0; i < blobs.length; i += 20) {
    const chunk = await Promise.all(blobs.slice(i, i + 20).map((b) => readBlob(b.pathname).then((d) => ({ pathname: b.pathname, d }))));
    out.push(...chunk);
  }
  return out;
}

console.log(`📦 Blob 읽는 중... (${WRITE ? "실제로 옮기기" : "미리보기"})`);
const users = (await readMany(await listAll("users/"))).map((x) => x.d).filter(Boolean);
const trees = (await readMany(await listAll("trees/"))).filter((x) => x.d);
const letters = (await readMany(await listAll("letters/"))).filter((x) => x.d);
console.log(`   회원 ${users.length}명, 트리 ${trees.length}개, 편지 ${letters.length}통`);

// 옛 편지에 장식 정보가 없으면 lib/ornaments.ts 와 같은 방식으로 골라줘요
const manifest = JSON.parse(readFileSync(path.join(process.cwd(), "lib", "asset-manifest.json"), "utf8"));
const ORN = manifest.filter((m) => m.category === "ornament").map((m) => m.key);
const ornamentOf = (l) => {
  if (l.ornament && ORN.includes(l.ornament)) return l.ornament;
  let h = 0;
  for (const c of l.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ORN.length ? ORN[h % ORN.length] : "ball";
};

if (!WRITE) {
  console.log("\n미리보기만 했어요. 실제로 옮기려면 끝에 --write 를 붙여 다시 실행하세요.");
  process.exit(0);
}

// ── Postgres에 쓰기 ──────────────────────────────────────────
const sql = neon(DB_URL);
const schemaTs = readFileSync(path.join(process.cwd(), "lib", "schema.ts"), "utf8");
const schema = schemaTs.slice(schemaTs.indexOf("`") + 1, schemaTs.lastIndexOf("`"));
for (const s of schema.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n").split(";").map((s) => s.trim()).filter(Boolean)) {
  await sql.query(s);
}

let uNew = 0;
const conflicts = [];
for (const u of users) {
  const r = await sql`
    INSERT INTO users (username, nickname, salt, hash, has_tree, created_at)
    VALUES (${u.username}, ${u.nickname}, ${u.salt}, ${u.hash}, ${!!u.hasTree}, ${u.createdAt ?? new Date().toISOString()})
    ON CONFLICT (username) DO NOTHING RETURNING username`;
  if (r.length) uNew++;
  else {
    const [ex] = await sql`SELECT hash FROM users WHERE username = ${u.username}`;
    if (ex && ex.hash !== u.hash) conflicts.push(u.username); // 같은 아이디로 새로 가입한 사람이 있음
  }
}

let tNew = 0;
for (const { pathname, d } of trees) {
  const username = pathname.replace(/^trees\//, "").replace(/\.json$/, "");
  const r = await sql`
    INSERT INTO trees (username, config) SELECT ${username}, ${JSON.stringify(d)}::jsonb
    WHERE EXISTS (SELECT 1 FROM users WHERE username = ${username})
    ON CONFLICT (username) DO NOTHING RETURNING username`;
  if (r.length) tNew++;
  await sql`UPDATE users SET has_tree = true WHERE username = ${username}`;
}

let lNew = 0;
for (const { pathname, d: l } of letters) {
  const owner = pathname.split("/")[1];
  const r = await sql`
    INSERT INTO letters (id, owner, from_name, memo, paper, ornament, size, created_at)
    SELECT ${l.id}, ${owner}, ${l.from}, ${l.memo}, ${l.paper ?? "snow"}, ${ornamentOf(l)}, ${l.size ?? 1}, ${l.createdAt}
    WHERE EXISTS (SELECT 1 FROM users WHERE username = ${owner})
    ON CONFLICT (id) DO NOTHING RETURNING id`;
  if (r.length) lNew++;
}

const [{ n: uTotal }] = await sql`SELECT count(*)::int AS n FROM users`;
const [{ n: tTotal }] = await sql`SELECT count(*)::int AS n FROM trees`;
const [{ n: lTotal }] = await sql`SELECT count(*)::int AS n FROM letters`;
console.log(`\n✅ 새로 넣음: 회원 ${uNew}, 트리 ${tNew}, 편지 ${lNew}`);
console.log(`   Postgres 전체: 회원 ${uTotal}, 트리 ${tTotal}, 편지 ${lTotal}`);
if (conflicts.length) console.log(`⚠️  같은 아이디로 이미 새로 가입한 계정(옛 데이터 안 덮어씀): ${conflicts.join(", ")}`);
