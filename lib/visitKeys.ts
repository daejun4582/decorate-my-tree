// 관심·체류시간 기록의 이름표 (서버/브라우저 공용). 여기 없는 이름은 서버가 받지 않아요
export const SCREENS = { home: "첫 화면", tree: "친구 트리", mine: "내 트리", edit: "꾸미기", play: "말랑 놀이터", friends: "친구 찾기", join: "가입·로그인" } as const;
export type Screen = keyof typeof SCREENS;
export const ACTS = { spin: "트리 만지기·돌려 보기", malang: "말랑이 만지기", letter: "장식(편지) 눌러 보기", write: "편지 쓰기 창 열기", peekwrite: "장식 보다가 편지 달기 누르기", music: "캐럴 직접 틀기", musicoff: "캐럴 직접 끄기", musicauto: "캐럴 저절로 시작", setting: "말랑이 설정 열기", mission: "미션 도감 열기", replyshow: "답장 받기 창 보기 (편지 쓴 사람)", replyask: "답장 받을 트리 만들기 누르기", replynotree: "트리 없는 답장 가입자 창 보기", replywait: "답장 기다려요 창 보기 (트리 주인)", replymaybe: "이름 같은 친구 창 보기 (트리 주인)", reply: "답장 쓰기 누르기", guestedit: "가입 없이 꾸미기 시작", guestsave: "가입 없이 꾸미고 저장 누르기", guestdone: "가입 후 꾸민 트리 자동 저장", joinsignup: "가입 화면 보기", joinlogin: "로그인 화면 보기", joinwelcome: "카카오 가입 아이디 정하기 화면 보기", kakao: "카톡으로 보내기 누르기", insta: "인스타로 보내기 누르기", lastcallshow: "크리스마스 전날 한 번 더 알리기 창 보기", lastcall: "한 번 더 알리기 누르기", leaveshow: "꾸미다 저장 안 하고 나가기 → 한 번 더 묻기 창 보기", leavego: "그래도 그냥 나가기", guestbackshow: "꾸미던 트리 이어서 저장 창 보기 (다시 온 손님)", guestback: "꾸미던 트리 이어서 저장하기 누르기", coaxshow: "잡아당겨 보세요 안내 보기 (아직 안 만져 본 사람)", treeset: "꾸미기 세트 고르기", frominsta: "인스타 스토리 링크로 들어옴", iwrite: "└ 인스타로 와서 편지 쓰기 창 열기", iletter: "└ 인스타로 와서 편지 달기", iedit: "└ 인스타로 와서 트리 꾸미기 시작", ijoin: "└ 인스타로 와서 가입하고 트리 저장", invite: "편지 쓴 사람: 같이 쓸 친구 부르기 누르기", invited: "└ 실제로 보냄 (카톡·공유·복사)", frominvite: "친구 부르기 링크로 들어옴", vwrite: "└ 친구 부르기로 와서 편지 쓰기 창 열기", vletter: "└ 친구 부르기로 와서 편지 달기", vedit: "└ 친구 부르기로 와서 트리 꾸미기 시작", vjoin: "└ 친구 부르기로 와서 가입하고 트리 저장" } as const;
export type Act = keyof typeof ACTS;
/** 한 번 방문해서 이만큼(초) 넘게 머물렀는지 */
export const STAYS = [10, 30, 60, 180, 600] as const;

/** 이름 → 한 번에 더할 수 있는 최댓값 */
export const VISIT_LIMITS: Record<string, number> = {
  visit: 1,
  ...Object.fromEntries(STAYS.map((s) => [`stay:${s}`, 1])),
  ...Object.fromEntries(Object.keys(ACTS).map((a) => [`act:${a}`, 1])),
  ...Object.fromEntries(Object.keys(SCREENS).flatMap((s) => [[`view:${s}`, 20], [`sec:${s}`, 120]])),
};
