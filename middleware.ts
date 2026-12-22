// 예전 주소(tree-letters-theta)로 들어오면 대표 주소(merry-treesmas)로 넘겨요. 주소 뒤(/tree/아이디?ref=…)는 그대로예요
// 화면 주소만 넘기고 /api 는 그대로 둬요 → 예전 주소로 이미 열어 둔 화면과 그 주소의 카카오 로그인이 깨지지 않게
import { NextResponse, type NextRequest } from "next/server";

const OLD_HOST = "tree-letters-theta.vercel.app";
const MAIN_HOST = "merry-treesmas.vercel.app";

export function middleware(req: NextRequest) {
  if (req.headers.get("host") !== OLD_HOST || req.method !== "GET") return NextResponse.next();
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${MAIN_HOST}`);
  return NextResponse.redirect(url, 307); // 임시 이동: 나중에 바꿔도 브라우저가 기억하지 않게
}

// 화면만 (api, _next, 그림·모델 같은 파일은 빼요)
export const config = { matcher: ["/((?!api/|_next/|.*\\.[a-zA-Z0-9]+$).*)"] };
