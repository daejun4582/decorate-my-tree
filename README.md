# 🎄 내 트리를 꾸며조!

[![CI](https://github.com/daejun4582/decorate-my-tree/actions/workflows/ci.yml/badge.svg)](https://github.com/daejun4582/decorate-my-tree/actions/workflows/ci.yml)

🌐 **사이트: https://tree-letters-theta.vercel.app**

> `main` 에 push 하면 GitHub Actions(CI: 타입 검사 + 빌드)와 Vercel 자동 배포(CD)가 같이 돌아요.
> PR 을 열면 미리보기 URL 이 자동으로 달려요.

학생 아이디어(편지지 고르기 → 이름 → 메모 → "셋다 작성하세요!!!")를 바탕으로 만든
3D 크리스마스 롤링페이퍼 사이트입니다. (참고 서비스: colormytree.me)

- **3D 에셋**: [KayKit Holiday Bits](https://kaylousberg.itch.io/holiday-bits) (CC0) — `public/models/kaykit/`
- **기술**: Next.js 15 (App Router) + three.js + Vercel Blob

## 흐름

1. 회원가입 (아이디 / 닉네임 / 비밀번호) → **첫 로그인 때 트리 꾸미기 화면(`/edit`)으로 이동**
2. **트리 주인은 기본만 꾸며요**: 트리 고르기(기본 = KayKit "빈 트리") → 색·키·통통함 → 트리 밑·방 소품
   - 🎁 트리 밑에: 선물상자, 눈사람, 과자집, 기차 … / 🛋️ 방 꾸미기: 안락의자, 러그 …
   - 바닥에 마우스를 올리면 반투명 미리보기, 클릭하면 "뿅" 하고 놓여요
   - "빈 트리"는 KayKit 전구 없는 트리에서 텍스처 색으로 원래 장식을 걷어낸 버전이에요 (`lib/assets.ts` → `stripOrnaments`)
3. 저장하면 `/tree/아이디` 방이 생겨요. 링크를 보내거나, 친구들이 **🔍 친구 트리 찾기(`/friends`)** 에서 아이디를 정확히 입력해서 찾아 들어와요 (전체 목록은 안 보여요)
4. **나무에 달리는 장식 = 친구들 편지.** 친구는 ① KayKit 장식(이미지) ② 이름 ③ 메모를 써서 달아요 (편지지는 선택)
   - 셋 중 하나라도 비면 `셋다 작성하세요!!!`
5. 장식에 마우스를 올리면 떠오르고 빛나며 "💌 From. 이름" 이 뜨고, 클릭하면 편지가 열려요
6. 편지 내용은 **트리 주인만, 크리스마스(12/25)부터** 읽을 수 있어요. 설정에서 편지 개수 숨기기 가능

## 로컬에서 실행

```bash
npm install
npm run dev
```

http://localhost:3000 — `BLOB_READ_WRITE_TOKEN` 이 없으면 데이터가 `.data/` 폴더에 저장돼요.

## Vercel 배포

> 이 저장소는 이미 Vercel 프로젝트 `tree-letters` 에 연결되어 있어요. 아래는 처음부터 새로 만들 때의 순서예요.

1. 이 폴더를 GitHub 저장소에 올리고 Vercel에서 **Import Project**
2. Vercel 프로젝트 → **Storage → Create → Blob** → 프로젝트에 연결
   (`BLOB_READ_WRITE_TOKEN` 이 자동으로 들어가요. 회원 정보가 들어가니 **Private** 스토어 권장)
3. **Settings → Environment Variables** 에 추가
   | 이름 | 값 |
   |---|---|
   | `SESSION_SECRET` | **필수.** 32자 이상 랜덤 문자열 (`openssl rand -hex 32`). Production·Preview 둘 다에 넣어요. 없으면 로그인이 에러로 멈춰요 |
   | `BLOB_ACCESS` | `private` (Public 스토어로 만들었다면 `public`) |
   | `LETTER_OPEN_DATE` | (선택) 편지 열람일. 테스트할 땐 지난 날짜 예: `2026-11-01T00:00:00+09:00` |
4. Redeploy

## 저장 구조 (Blob)

```
users/{아이디}.json            회원 (비밀번호는 scrypt 해시)
trees/{아이디}.json            트리 꾸미기 설정
letters/{아이디}/{편지id}.json  편지 하나당 파일 하나 (동시에 여러 명이 써도 안 겹침)
```

## 코드 지도 (학생들이 AI와 고쳐볼 곳)

| 파일 | 내용 |
|---|---|
| `components/TreeScene.tsx` | three.js 장면: 방, 트리, 전구, 눈, 편지봉투, 클릭 처리 |
| `lib/assets.ts` | KayKit 모델 불러오기, 색 입히기, 크기 맞추기, 썸네일 |
| `scripts/build-asset-manifest.mjs` | `public/models` 를 훑어서 모델 목록·한글 이름·분류 생성 |
| `lib/papers.ts` | 편지지 목록 (학생 아이디어의 "배열로 이미지 나열") |
| `app/edit/page.tsx` | 트리 꾸미기 화면 |
| `app/tree/[username]/page.tsx` | 트리 보기 + 편지 달기 / 읽기 |

새 3D 모델(.gltf/.glb)은 `public/models/` 에 넣고 `npm run assets` (또는 `npm run dev`) 하면 자동으로 장식 목록에 나와요.

### AI 프롬프트 예시

- "TreeScene.tsx에서 트리 꼭대기 별이 반짝반짝 크기가 커졌다 작아지게 해줘"
- "눈송이를 하얀 점 말고 분홍색 하트 모양으로 바꿔줘"
- "트리 주위를 KayKit 기차(train_locomotive)가 빙글빙글 돌게 해줘"
- "papers.ts에 '루돌프' 편지지를 하나 추가해줘"
- "전구 색을 금색 한 가지로 바꾸고 더 천천히 깜빡이게 해줘"
