# 숫자를 세는 방법

## 원칙

- **누구인지는 세지 않아요.** 하루에 "몇 번, 몇 초"만 합계로 모아요(`stats(day, key, n)` 테이블).
- 한 행동은 **한 방문(브라우저 탭)에 한 번**만 세요. 같은 사람이 같은 창을 여러 번 봐도 그 방문에서는 1이에요.
- 버튼을 누른 횟수만이 아니라 **창이 실제로 화면에 뜬 횟수**도 같이 세요. 그래야 "안 본 건지, 보고 안 누른 건지" 구분돼요.
- 편지 내용이나 이름을 분석에 쓰지 않아요. 개별 사례는 A, B, T1처럼 익명으로 불러요.

## 어디에 있나

| 파일 | 하는 일 |
|---|---|
| `lib/track.ts` | 브라우저에서 세고 30초마다(또는 화면을 떠날 때) 한꺼번에 `/api/stat`으로 보내요 |
| `lib/visitKeys.ts` | 세는 이름표. 여기 없는 이름은 서버가 받지 않아요 |
| `app/api/stat` | 받은 숫자를 하루 합계에 더해요 |
| `/admin` | 운영자 현황판 (환경 변수 `ADMIN_USERS`의 계정만) |

## 세는 이름

| 이름 | 뜻 |
|---|---|
| `visit` | 방문 (탭 하나에 1) |
| `open` | 친구 트리 링크로 열림 |
| `share` | 공유 |
| `letter` | 편지가 달림 |
| `view:<화면>` / `sec:<화면>` | 화면을 본 횟수 / 머문 초 (`home`, `tree`, `mine`, `edit`, `play`, `friends`, `join`) |
| `stay:10/30/60/180/600` | 한 방문에서 그만큼 머문 사람 |
| `act:<행동>` | 아래 표 |

### 행동 (`act:`)

| 묶음 | 이름 |
|---|---|
| 둘러보기 | `spin` 트리 돌리기, `malang` 말랑이 만지기, `letter` 장식 눌러 보기, `setting`, `mission` |
| 편지 | `write` 편지 쓰기 창, `peekwrite` 장식 보다가 편지 달기 |
| 공유 | `kakao` 카톡으로 보내기, `insta` 인스타 스토리 |
| 답장 | `replyshow` 답장 받기 창 → `replyask` 누름, `replynotree` 트리 없는 답장 가입자 창, `replywait` / `replymaybe` 트리 주인 창, `reply` 답장 쓰기 |
| 가입 전 꾸미기 | `guestedit` 시작 → `guestsave` 저장 누름 → `guestdone` 가입 후 자동 저장 |
| 나가기 | `leaveshow` 한 번 더 묻기 창 → `leavego` 그래도 나감, `guestbackshow` 다시 온 손님 창 → `guestback` 이어서 저장 |
| 가입 화면 | `joinsignup` 가입, `joinlogin` 로그인, `joinwelcome` 카카오 아이디 정하기 |
| 캐럴 | `musicauto` 저절로 시작, `musicoff` 끔, `music` 직접 틀기 |
| 전날 알리기 | `lastcallshow` 창 → `lastcall` 누름 |

새로 셀 게 생기면 `ACTS`에 이름과 설명을 넣고, 창이 뜰 때와 누를 때를 **둘 다** 세요.

## 운영 DB에서 직접 보기 (읽기만)

운영 DB 주소는 Vercel 환경 변수에 있어요. 저장소에 비밀 값을 남기지 않고, 이렇게 잠깐 빌려서 읽기만 해요.

```bash
vercel env run -e production -- node 조회.mjs
```

`조회.mjs` 예시 (합계만 뽑아요):

```js
import { createRequire } from "module";
const { neon } = createRequire(process.cwd() + "/package.json")("@neondatabase/serverless");
const sql = neon(process.env.DATABASE_URL);
console.table(await sql.query(`SELECT day::text, key, n FROM stats WHERE day >= current_date - 2 ORDER BY key, day`));
```

조회 파일은 저장소 밖(임시 폴더)에 두고, 다 쓰면 지워요.

## 자주 보는 비율

| 비율 | 계산 |
|---|---|
| 편지 쓰기 전환 | `act:write` ÷ `open` |
| 답장 받기 전환 | `act:replyask` ÷ `act:replyshow` |
| 가입 전 꾸미기 완주 | `act:guestdone` ÷ `act:guestedit` |
| 퍼지는 힘 (K에 가까운 값) | 그날 친구 링크로 가입한 사람 ÷ 전날 만든 트리 수 |
