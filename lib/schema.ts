// 내 트리를 꾸며조! — Postgres(Neon) 스키마
// 앱이 처음 DB에 접속할 때 자동으로 실행돼요 (lib/db.ts → db())
// 표를 바꾸고 싶으면 여기를 고치세요. (IF NOT EXISTS 라 여러 번 실행돼도 안전해요)
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  username   text PRIMARY KEY,
  nickname   text NOT NULL,
  salt       text NOT NULL,
  hash       text NOT NULL,            -- scrypt 비밀번호 해시 (카카오로만 가입했으면 빈칸)
  has_tree   boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  pw_changed_at timestamptz            -- 비밀번호를 바꾼 때 (이보다 먼저 한 로그인은 모두 풀려요)
);

CREATE TABLE IF NOT EXISTS trees (
  username   text PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE,
  config     jsonb NOT NULL,           -- 트리 꾸미기 설정 (lib/types.ts TreeConfig)
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS letters (
  id         text PRIMARY KEY,
  owner      text NOT NULL REFERENCES users(username) ON DELETE CASCADE,  -- 트리 주인
  from_name  text NOT NULL,
  memo       text NOT NULL,
  paper      text NOT NULL,
  ornament   text NOT NULL,
  size       real NOT NULL DEFAULT 1,  -- 편지 장식 크기
  from_user  text,                     -- 로그인한 친구가 썼으면 그 아이디
  reply      text,                     -- 답장: 'ask' 받고 싶대요 / 'done' 답장했어요 / 'no' 이름만 같은 다른 사람 / 빈칸 = 부탁 안 함 (누가 썼는지 주인에게 안 보여요)
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS letters_owner_idx ON letters (owner, created_at);

-- 내 친구 목록 (나만 볼 수 있어요)
CREATE TABLE IF NOT EXISTS friends (
  owner      text NOT NULL REFERENCES users(username) ON DELETE CASCADE,  -- 목록 주인 (나)
  friend     text NOT NULL REFERENCES users(username) ON DELETE CASCADE,  -- 친구
  saved      boolean NOT NULL DEFAULT false,  -- ⭐ 친구 추가로 저장했는지
  wrote      boolean NOT NULL DEFAULT false,  -- 내가 편지를 써 준 적이 있는지
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner, friend)
);

-- 내 말랑 친구 (어디서나 따라다니는 비서) + 미션 기록
CREATE TABLE IF NOT EXISTS malang (
  username    text PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE,
  friend      text NOT NULL DEFAULT 'mochi',   -- 고른 말랑 친구 (lib/malang.ts)
  acc         text NOT NULL DEFAULT 'plain',   -- 고른 꾸미기 ('plain' = 아직 안 고름 → 산타 모자, 'none' = 직접 '없음')
  shared      boolean NOT NULL DEFAULT false,  -- 내 트리 링크를 공유해 봤는지
  squish      integer NOT NULL DEFAULT 0,      -- 말랑한 횟수
  referred_by text,                            -- 누구 링크로 가입했는지 (친구 데려오기 미션)
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS malang_ref_idx ON malang (referred_by);

-- 카카오 로그인 연결 (카카오 회원번호 ↔ 우리 아이디, 하나씩만)
CREATE TABLE IF NOT EXISTS kakao (
  kakao_id   text PRIMARY KEY,
  username   text NOT NULL UNIQUE REFERENCES users(username) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 링크 공유 횟수 (날짜별 숫자만, 누구인지는 저장하지 않아요)
CREATE TABLE IF NOT EXISTS stats (
  day        date NOT NULL,                    -- 한국 날짜
  key        text NOT NULL,                    -- share 보내기 / open 링크 열기 / letter 링크로 와서 편지
  n          integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key)
);
`;

/** 이미 만들어진 DB에 나중에 추가한 칼럼들 (여러 번 실행해도 안전) */
export const MIGRATIONS = [
  "ALTER TABLE letters ADD COLUMN IF NOT EXISTS size real NOT NULL DEFAULT 1",
  "ALTER TABLE letters ADD COLUMN IF NOT EXISTS from_user text",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS pw_changed_at timestamptz",
  "CREATE TABLE IF NOT EXISTS schema_v2 (at timestamptz NOT NULL DEFAULT now())",
  "CREATE TABLE IF NOT EXISTS schema_v3 (at timestamptz NOT NULL DEFAULT now())",
  "ALTER TABLE letters ADD COLUMN IF NOT EXISTS reply text",
  // 답장 기능이 생기기 전 편지 (딱 한 번만). 자기 닉네임으로 쓴 편지만 이어요 — 다른 이름으로 몰래 쓴 사람은 알려지면 안 돼요
  // ① 편지를 쓴 뒤 가입한 사람: 편지를 쓴 기록이 있고 이름도 닉네임과 같으면 그 사람 편지로
  `UPDATE letters l SET from_user = u.username FROM friends f JOIN users u ON u.username = f.owner
   WHERE to_regclass('public.schema_v4') IS NULL AND f.wrote AND l.owner = f.friend AND l.from_user IS NULL AND l.from_name = u.nickname
     AND NOT EXISTS (SELECT 1 FROM letters x WHERE x.owner = f.friend AND x.from_user = f.owner)
     AND (SELECT count(*) FROM letters y WHERE y.owner = f.friend AND y.from_user IS NULL AND y.from_name = u.nickname) = 1`,
  // ② 주인이 그 뒤에 편지를 써 줬으면 '답장 완료', 아니면 '답장 기다려요' (그 편지가 이미 답장이었으면 빼요)
  `UPDATE letters l SET reply = CASE WHEN EXISTS (SELECT 1 FROM letters b WHERE b.owner = l.from_user AND b.from_user = l.owner AND b.created_at > l.created_at) THEN 'done' ELSE 'ask' END
   FROM users u WHERE to_regclass('public.schema_v4') IS NULL AND u.username = l.from_user AND l.from_name = u.nickname AND l.owner <> l.from_user AND l.reply IS NULL
     AND NOT EXISTS (SELECT 1 FROM letters a WHERE a.owner = l.from_user AND a.from_user = l.owner AND a.created_at < l.created_at)`,
  "CREATE TABLE IF NOT EXISTS schema_v4 (at timestamptz NOT NULL DEFAULT now())", // 여기까지 끝났다는 표시 (맨 마지막)
];
/** 이 테이블이 있으면 스키마·마이그레이션이 다 끝난 거예요 (새 표·칼럼을 추가하면 schema_v5 처럼 올려요) */
export const SCHEMA_MARKER = "public.schema_v4";
