// 운영자용: 비밀번호를 잊은 회원의 비밀번호를 새로 정해 주기
// ─────────────────────────────────────────────────────────────
// 비밀번호는 scrypt 해시로만 저장돼서 원래 비밀번호는 아무도 알 수 없어요. 새 비밀번호로 바꿔 주는 것만 돼요.
// 트리·편지·말랑이 기록은 그대로예요.
//
// 사용법 (배포된 사이트):
//   vercel env pull .env.migrate --environment=production --yes
//   node scripts/reset-password.mjs .env.migrate <아이디>
//   rm .env.migrate
//
// 사용법 (로컬 .data/ 폴더):
//   node scripts/reset-password.mjs --local <아이디>
//
// 새 비밀번호는 실행하면 물어봐요 (화면에 안 보이고, 명령 기록에도 안 남아요).
// ─────────────────────────────────────────────────────────────
import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";
import { scryptSync, randomBytes } from "crypto";
import readline from "readline";
import { neon } from "@neondatabase/serverless";

const [envFile, rawName] = process.argv.slice(2);
const username = String(rawName ?? "").trim().toLowerCase();
if (!envFile || !/^[a-z0-9_]{3,20}$/.test(username)) {
  console.error("사용법: node scripts/reset-password.mjs <env 파일 | --local> <아이디>");
  process.exit(1);
}

// 비밀번호 묻기 (입력한 글자는 * 로 보여요)
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
let asking = "";
rl._writeToOutput = (s) => { rl.output.write(asking && !s.includes(asking) ? s.replace(/[^\r\n]/g, "*") : s); };
const lines = rl[Symbol.asyncIterator]();
async function askHidden(question) {
  asking = question; process.stdout.write(question);
  const { value } = await lines.next();
  asking = ""; if (!process.stdin.isTTY) process.stdout.write("\n");
  return value ?? "";
}

const pw = await askHidden("새 비밀번호 (4자 이상): ");
const again = await askHidden("한 번 더: ");
rl.close();
if (pw.length < 4) { console.error("비밀번호는 4자 이상이어야 해요. 바꾸지 않았어요."); process.exit(1); }
if (pw !== again) { console.error("두 번 입력한 비밀번호가 달라요. 바꾸지 않았어요."); process.exit(1); }

// lib/auth.ts 의 hashPassword 와 똑같이 만들어요
const salt = randomBytes(16).toString("hex");
const hash = scryptSync(pw, salt, 32).toString("hex");

if (envFile === "--local") {
  const file = path.join(process.cwd(), ".data", "users", `${username}.json`);
  if (!existsSync(file)) { console.error(`로컬에 ${username} 회원이 없어요.`); process.exit(1); }
  const u = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify({ ...u, salt, hash, pwChangedAt: new Date().toISOString() }, null, 2));
  console.log(`✓ 로컬 ${username}(${u.nickname}) 비밀번호를 바꿨어요.`);
  process.exit(0);
}

// .env 파일 읽기 (값은 화면에 출력하지 않아요)
for (const line of readFileSync(envFile, "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
}
const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!DB_URL) { console.error("DATABASE_URL 이 없어요 (vercel env pull 로 받은 파일인지 확인해 주세요)"); process.exit(1); }

const sql = neon(DB_URL);
// pw_changed_at: 이보다 먼저 한 로그인은 모두 풀려요 (lib/auth.ts)
const rows = await sql`UPDATE users SET salt = ${salt}, hash = ${hash}, pw_changed_at = now() WHERE username = ${username} RETURNING nickname`;
if (!rows.length) { console.error(`${username} 회원이 없어요. 바꾸지 않았어요.`); process.exit(1); }
console.log(`✓ ${username}(${rows[0].nickname}) 비밀번호를 바꿨어요. 이제 새 비밀번호로 로그인할 수 있어요.`);
