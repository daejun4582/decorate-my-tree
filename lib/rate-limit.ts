// 간단한 요청 횟수 제한 (IP별, 서버 메모리에 저장)
// Vercel 에서는 서버 인스턴스마다 따로 세기 때문에 완벽하진 않아요.
// 아이디를 마구 대입해 보는 걸 느리게 만드는 용도예요.
const hits = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 5000;

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || req.headers.get("x-real-ip") || "unknown").slice(0, 64);
}

/** windowMs 동안 limit 번까지 허용. 넘으면 false */
export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.resetAt <= now) {
    if (hits.size >= MAX_KEYS) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      if (hits.size >= MAX_KEYS) hits.clear();
    }
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  h.count += 1;
  return h.count <= limit;
}
