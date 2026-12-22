// 공유할 때 쓰는 대표 주소 (예전 주소 tree-letters-theta 로 들어온 사람도 친구에겐 대표 주소를 보내요)
// Vercel 이 배포할 때 NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL 을 넣어 줘요. 내 컴퓨터에선 없으니 지금 주소를 써요
const PROD = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
export const siteOrigin = () => (PROD ? `https://${PROD}` : typeof location === "undefined" ? "" : location.origin);
