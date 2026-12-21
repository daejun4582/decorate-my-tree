// 운영자 현황판 — 숫자만 보여 줘요 (누가 무슨 편지를 썼는지는 안 나와요)
import type { AdminStats as Stats } from "@/lib/db";

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-");

export default function AdminStats({ s }: { s: Stats }) {
  const today = s.days[0];
  const max = Math.max(1, ...s.days.map((d) => Math.max(d.users, d.letters)));
  const cards = [
    { k: "가입", n: s.users, today: today.users },
    { k: "편지", n: s.letters, today: today.letters },
    { k: "만든 트리", n: s.trees },
    { k: "편지 받은 트리", n: s.treesWithLetters },
  ];
  return (
    <section className="card admin-stats">
      <h1>📊 현황판</h1>
      <p className="sub">새로고침하면 지금 숫자로 바뀌어요 · 날짜는 한국 시간</p>
      <dl className="as-cards">
        {cards.map((c) => (
          <div key={c.k}>
            <dt>{c.k}</dt>
            <dd>{c.n.toLocaleString()}{c.today !== undefined && <small>오늘 +{c.today.toLocaleString()}</small>}</dd>
          </div>
        ))}
      </dl>

      <h2>최근 7일</h2>
      <table>
        <thead><tr><th scope="col">날짜</th><th scope="col">가입</th><th scope="col">편지</th></tr></thead>
        <tbody>
          {s.days.map((d, i) => (
            <tr key={d.day}>
              <th scope="row">{i === 0 ? "오늘" : `${+d.day.slice(5, 7)}/${+d.day.slice(8)}`}</th>
              <td><i className="u" style={{ width: `${(d.users / max) * 60}%` }} />{d.users}</td>
              <td><i className="l" style={{ width: `${(d.letters / max) * 60}%` }} />{d.letters}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>링크 공유</h2>
      <table className="as-link">
        <thead><tr><th scope="col">단계</th><th scope="col">오늘</th><th scope="col">전체</th></tr></thead>
        <tbody>
          {([
            ["링크를 보냄", s.link.share.today, s.link.share.total],
            ["친구가 링크를 엶", s.link.open.today, s.link.open.total],
            ["그 링크로 편지를 씀", s.link.letter.today, s.link.letter.total],
            ["그 링크로 가입함", s.invitedToday, s.invited],
          ] as const).map(([k, a, b]) => <tr key={k}><th scope="row">{k}</th><td>{a.toLocaleString()}</td><td>{b.toLocaleString()}</td></tr>)}
        </tbody>
      </table>
      <p className="as-note">가입은 처음부터, 나머지 셋은 2026년 12월 21일부터 센 횟수예요. 보냄은 공유 창에서 버튼을 누른 횟수예요.</p>

      <h2>어디까지 했나요</h2>
      <ul>
        <li>가입한 사람 중 트리를 만든 사람 <b>{pct(s.trees, s.users)}</b></li>
        <li>트리를 만든 사람 중 링크를 보낸 사람 <b>{pct(s.shared, s.trees)}</b></li>
        <li>트리 중 편지를 받은 트리 <b>{pct(s.treesWithLetters, s.trees)}</b></li>
      </ul>
    </section>
  );
}
