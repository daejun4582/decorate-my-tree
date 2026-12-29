# 🎄 메리 트리스마스

> ✨ 말랑산타와 함께하는 ✨ · **내 트리를 꾸며조!** 크리스마스 롤링페이퍼

[![CI](https://github.com/daejun4582/decorate-my-tree/actions/workflows/ci.yml/badge.svg)](https://github.com/daejun4582/decorate-my-tree/actions/workflows/ci.yml)

🌐 **사이트: https://merry-treesmas.vercel.app**

📌 **프로젝트 정리 (결과 숫자 · 대표 사례 · 배운 점):** [docs/PORTFOLIO.md](docs/PORTFOLIO.md)

📈 **숫자를 보고 고친 기록과 마케팅 시도:** [docs/growth](docs/growth/README.md)

나만의 3D 트리를 꾸미고 링크를 친구에게 보내면, 친구들이 트리에 장식으로 편지를 달아 줘요.
편지는 크리스마스에 열어 봐요. 화면 오른쪽 아래에는 만지면 말랑하게 반응하는 **말랑산타**가 따라다니며 길을 알려 줘요.

학생 아이디어(편지지 고르기 → 이름 → 메모 → "셋다 작성하세요!!!")를 바탕으로 만든 코딩스튜디오 프로젝트예요. (참고 서비스: colormytree.me)

> `main` 에 push 하면 GitHub Actions(CI: 타입 검사 + 빌드)와 Vercel 자동 배포(CD)가 같이 돌아요.
> PR 을 열면 미리보기 URL 이 자동으로 달려요.

## 기술

| 부분 | 쓴 것 |
|---|---|
| 웹 | Next.js 15 (App Router) + React 19 + TypeScript |
| 3D 트리 | three.js · 파스텔 클레이 트리(코드로 만든 트리) + [KayKit Holiday Bits](https://kaylousberg.itch.io/holiday-bits) (CC0) |
| 말랑이 | 그림 한 장을 휘게 하는 2D 말랑 엔진 (`lib/malangEngine.ts`, WebGL) |
| 데이터 | Neon Postgres (Vercel 연동) · 로컬에서는 `.data/` 폴더에 JSON |
| 배포 | Vercel (함수 지역 싱가포르 `sin1`, DB와 같은 곳) |

## 흐름

1. **첫 화면** — "메리 트리스마스" + 크리스마스까지 남은 시간. 가입하거나 🔍 친구 트리를 찾아가요
2. **회원가입** (카카오 로그인, 또는 아이디 / 닉네임 / 비밀번호) → 첫 로그인 때 **트리 꾸미기(`/edit`)** 로 이동, 말랑이가 칸을 하나씩 짚어 주며 안내해요 (아래 '첫 여행 미션')
3. **트리 주인은 기본만 꾸며요**
   - 🌲 트리 고르기(파스텔 클레이 트리 / KayKit 트리) → 🎨 색 조합·키·통통함 → 🌙 배경(눈 내리는 밤 등) → ✨ 전구·눈 효과
   - 🎁 방 꾸미기: 선물상자, 눈사람, 과자집, 기차, 안락의자… 바닥에 올리면 미리보기, 클릭하면 "뿅"
   - 🔒 설정: 편지 개수 숨기기
4. **링크 보내기** — 저장하면 `/tree/아이디` 방이 생겨요. 공유창에서 링크 복사·카톡으로 보내기·QR 코드
   - 친구는 **🔍 친구 트리 찾기(`/friends`)** 에서 아이디를 정확히 입력해야 찾을 수 있어요 (전체 목록은 안 보여요). ⭐ 저장해 두면 친구 목록에 남아요
5. **나무에 달리는 장식 = 친구들 편지.** 친구는 ① 장식 ② 이름 ③ 메모를 써서 달아요 (편지지는 선택). 셋 중 하나라도 비면 `셋다 작성하세요!!!`
6. 장식에 마우스를 올리면 떠오르며 "💌 From. 이름", 클릭하면 편지가 열려요. **편지 내용은 트리 주인만, 크리스마스(12/25)부터** 읽을 수 있어요
   - 🎅 트리를 완성하면 **의문의 산타** 편지가 한 통 달려요 (`lib/santa.ts`). 저장하지 않고 보여 줄 때 붙여서 미션·현황판 숫자에는 안 들어가요

## 🧸 말랑 비서

모든 화면 오른쪽 아래에서 따라다니는 친구예요 (`components/MalangDock.tsx`, `app/layout.tsx` 에 한 번만 들어가요).

- **꾹 누르거나 잡아당기면** 말랑하게 늘어나요. 버튼은 도각 소리가 나고, 말랑이 소리는 처음에 꺼져 있어 ⚙️ 설정에서 켜요. 화면에 맞는 한마디(D-day, 새 편지, 다음 미션…)를 해 줘요
- 발밑 **⚙️ 설정**: 친구 고르기 · 꾸미기(산타 모자, 목도리, 루돌프 뿔) · 소리 · 크기 · 자리 옮기기 · 숨기기 · 계정. ⚙️ 버튼을 잡고 끌어도 말랑이가 옮겨지고, 자리는 그 기기에 저장돼요. 잠긴 친구를 누르면 만나는 방법을 알려 줘요
- **첫 여행 미션**: ① 가입 → ② 트리 꾸미기 → ③ 링크 보내기. 하나 끝날 때마다 말랑이가 큰 화면으로 나와 다음 미션으로 이어 줘요. 친구 링크로 와서 편지를 쓴 사람도 같은 미션으로 이어지고, 하루 안에 가입하면 그 편지도 '편지 쓰기' 미션으로 쳐 줘요. 화면은 `components/MalangQuest.tsx`, 나오는 때와 말은 `MalangDock.tsx` → `openScene`
- **답장 받기**: 편지를 달면 "답장을 받으려면 내 트리가 있어야 해요" 창이 떠서 트리 만들기로 이어져요. 트리를 완성하면 편지를 받은 친구에게 "○○님이 답장을 기다려요!" 창이 뜨고, 편지함에서 그 편지 옆에 '답장 쓰기' → '✓ 답장 완료'가 보여요. 답장 상태는 편지마다 저장하고(`letters.reply`), 답장을 부탁하지 않은 편지는 누가 썼는지 알리지 않아요. 로그인 없이 쓴 편지는 이름이 회원 닉네임과 똑같을 때만(그 닉네임이 한 명일 때) '이 친구가 맞나요?' 하고 물어본 뒤 이어요. 첫 답장 선물은 💗 하트 퐁퐁(`lib/malangHearts.ts`)
- **다음 할 일 안내**: 미션 목록은 따로 없어요. 트리를 저장하거나, 링크를 보내거나, 편지를 달면 말랑이가 그 자리에서 받은 선물과 다음 할 일을 버튼과 함께 알려 줘요. 순서와 말은 `lib/malang.ts` → `MALANG_MISSIONS`

  | 할 일 | 선물 |
  |---|---|
  | 가입하기 | 말랑산타 + 🎅 산타 모자 |
  | 내 트리 만들기 | 진저쿠키 |
  | 내 트리 링크 공유하기 | **별젤리·코코아·방울이 3명 한꺼번에** + 🧣 목도리 |
  | 친구 트리에 편지 1통 쓰기 | 트리젤리 + 🦌 루돌프 뿔 |
  | 첫 편지 받기 | 🎉 축하 |

- **🎮 말랑 놀이터(`/malang`)**: 말랑이를 화면 가득 크게 만져 보는 곳

## 로컬에서 실행

```bash
npm install
npm run dev
```

http://localhost:3000 — `DATABASE_URL` 이 없으면 데이터가 `.data/` 폴더에 저장되고, `SESSION_SECRET` 이 없으면 임시 키를 써요 (서버를 다시 켜면 로그인이 풀려요).

## Vercel 배포

> 이 저장소는 이미 Vercel 프로젝트 `tree-letters` 에 연결되어 있어요 (main → 프로덕션, PR → 미리보기). 아래는 처음부터 새로 만들 때의 순서예요.

1. GitHub 저장소를 Vercel에서 **Import Project**
2. Vercel 프로젝트 → **Storage → Neon (Postgres)** 연결 → `DATABASE_URL` 이 자동으로 들어가요. 표(테이블)는 처음 쓸 때 자동으로 만들어져요 (`lib/schema.ts`)
3. **Settings → Environment Variables**
   | 이름 | 값 |
   |---|---|
   | `SESSION_SECRET` | **필수.** 32자 이상 랜덤 문자열 (`openssl rand -hex 32`). Production·Preview 둘 다 |
   | `LETTER_OPEN_DATE` | (선택) 편지 열람일. 테스트할 땐 지난 날짜 예: `2026-11-01T00:00:00+09:00` |
   | `CONTACT` | (선택) `/privacy` 개인정보 안내에 보여 줄 문의 주소 |
4. Redeploy

## 💬 카카오 로그인과 비밀번호 찾기

카카오에서 받는 건 회원번호와 (동의했으면) 닉네임뿐이에요. 토큰은 저장하지 않아요 (`lib/kakao.ts`).

- **처음 오는 사람**: 카카오 로그인 → `/welcome` 에서 아이디·닉네임만 정하면 끝 (비밀번호 없음). 예전 아이디가 있으면 여기서 연결해요
- **기존 회원**: 아이디·비밀번호 그대로. `/account`(내 계정)에서 카카오를 연결할 수 있어요
- **`/forgot`** 비밀번호 찾기: 연결한 카카오로 인증 → 새 비밀번호. 연결한 적이 없으면 아래 운영자 재설정을 써요

**켜는 법** ([카카오 디벨로퍼스](https://developers.kakao.com)) — 키를 넣기 전에는 카카오 버튼이 안 보여요

1. 앱 만들기 → `[카카오 로그인] > [사용 설정]` 상태 **ON**
2. `[앱] > [플랫폼 키] > [REST API 키]` 의 리다이렉트 URI 에 `https://tree-letters-theta.vercel.app/api/auth/kakao/callback` 등록 (로컬은 `http://localhost:3000/api/auth/kakao/callback`)
3. 같은 화면의 REST API 키 → `KAKAO_REST_API_KEY`, 클라이언트 시크릿 → `KAKAO_CLIENT_SECRET` 환경 변수로 넣고 Redeploy
4. **카톡으로 바로 공유** 켜기: `[앱] > [플랫폼 키] > [JavaScript 키]` 의 JavaScript SDK 도메인에 `https://merry-treesmas.vercel.app` 등록, `[앱] > [제품 링크 관리] > [웹 도메인]` 에도 같은 주소 등록 → JavaScript 키를 `NEXT_PUBLIC_KAKAO_JS_KEY` 로 넣고 Redeploy. 키가 없으면 휴대폰 기본 공유창이 열려요 (`lib/kakaoShare.ts`)
5. (선택) `[카카오 로그인] > [동의항목]` 에서 닉네임을 켜면 가입할 때 닉네임이 미리 채워져요

## 🔑 운영자: 비밀번호 재설정

비밀번호는 scrypt 해시로만 저장돼서 원래 비밀번호는 아무도 알 수 없어요. 잊은 회원에게는 새 비밀번호를 정해 줘요.

- **사이트에서:** 환경 변수 `ADMIN_USERS` 에 적힌 아이디로 로그인 → `/admin` 에서 아이디와 새 비밀번호 입력 (다른 사람에겐 404)
- **터미널에서:** `vercel env pull .env.migrate --environment=production --yes` → `node scripts/reset-password.mjs .env.migrate <아이디>` → `rm .env.migrate`
- 말랑 미션을 모두 열어 줄 아이디는 `MALANG_UNLOCK_ALL` 에 쉼표로 적어요

## 저장 구조 (Postgres)

| 표 | 내용 |
|---|---|
| `users` | 회원 (비밀번호는 scrypt 해시) |
| `trees` | 트리 꾸미기 설정 |
| `letters` | 편지 (트리 주인별) |
| `friends` | ⭐ 저장한 친구 트리 |
| `malang` | 내 말랑이(친구·꾸미기)와 미션 진행도 |
| `stats` | 링크 공유 횟수, 화면별 체류시간, 써 본 기능 (날짜별 숫자만. `lib/track.ts`, `lib/visitKeys.ts`) |
| `kakao` | 카카오 회원번호 ↔ 아이디 연결 |

예전 Vercel Blob 데이터는 `scripts/migrate-blob-to-postgres.mjs` 로 옮겼어요.

## 코드 지도 (학생들이 AI와 고쳐볼 곳)

| 파일 | 내용 |
|---|---|
| `app/page.tsx` | 첫 화면(랜딩). 그림은 `public/landing/` |
| `app/tree/[username]/layout.tsx` | 트리 링크를 카톡에 보냈을 때 뜨는 제목 (그림은 `public/og.jpg`) |
| `app/edit/page.tsx` | 트리 꾸미기 화면 |
| `app/tree/[username]/page.tsx` | 트리 보기 + 편지 달기 / 읽기 |
| `components/TreeScene.tsx` | three.js 장면: 방, 트리, 전구, 눈, 편지봉투, 클릭 처리 |
| `lib/pastelTree.ts` | 파스텔 클레이 트리 모양·색 |
| `lib/assets.ts` | KayKit 모델 불러오기, 색 입히기, 크기 맞추기, 썸네일 |
| `lib/santa.ts` | 의문의 산타 편지 문구 |
| `lib/papers.ts` | 편지지 목록 (학생 아이디어의 "배열로 이미지 나열") |
| `components/MalangQuest.tsx` | 첫 여행 미션: 1·2·3 진행 줄과 축하 장면 |
| `components/MalangDock.tsx` | 말랑 비서: 대사, 다음 할 일 안내, ⚙️ 설정창 |
| `lib/malang.ts` | 말랑 친구·꾸미기·미션 목록 |
| `lib/malangBgm.ts` | 캐럴 배경음악 목록 |
| `components/ShareSheet.tsx` | 링크·카톡·QR 공유창 |
| `scripts/build-asset-manifest.mjs` | `public/models` 를 훑어서 모델 목록·한글 이름·분류 생성 |

새 3D 모델(.gltf/.glb)은 `public/models/` 에 넣고 `npm run assets` (또는 `npm run dev`) 하면 자동으로 장식 목록에 나와요.

### AI 프롬프트 예시

- "TreeScene.tsx에서 트리 꼭대기 별이 반짝반짝 크기가 커졌다 작아지게 해줘"
- "눈송이를 하얀 점 말고 분홍색 하트 모양으로 바꿔줘"
- "MalangDock.tsx의 FUN 대사에 내가 만든 말 3개를 추가해줘"
- "malang.ts에서 '편지 5통 받기' 미션을 하나 더 만들어줘"
- "papers.ts에 '루돌프' 편지지를 하나 추가해줘"

## 출처

- 3D 모델: KayKit Holiday Bits (CC0)
- 효과음: `public/malang/CREDITS.txt` (Freesound CC0, Kenney CC0)
- 캐럴: Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 3.0. 곡별 출처는 `public/malang/CREDITS.txt`
