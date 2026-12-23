// 운영자 현황판 — 숫자만 보여 줘요 (누가 무슨 편지를 썼는지는 안 나와요)
import type { AdminStats as Stats } from "@/lib/db";
import { ACTS, SCREENS, STAYS } from "@/lib/visitKeys";

const time = (sec: number) => (sec < 60 ? `${Math.round(sec)}초` : `${Math.floor(sec / 60)}분 ${Math.round(sec % 60)}초`);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-");

export default function AdminStats({ s }: { s: Stats }) {
  const today = s.days[0];
  const yest = s.days[1];
  const max = Math.max(1, ...s.days.map((d) => Math.max(d.letters, d.share)));
  const v = (k: string) => s.visit[k] ?? 0, visits = v("visit");
  const totalSec = Object.keys(SCREENS).reduce((a, k) => a + v(`sec:${k}`), 0);
  const acts = Object.entries(ACTS).map(([k, name]) => ({ name, n: v(`act:${k}`) })).sort((a, b) => b.n - a.n);
  const screens = Object.entries(SCREENS).map(([k, name]) => ({ name, views: v(`view:${k}`), sec: v(`sec:${k}`) })).sort((a, b) => b.sec - a.sec);
  // 오늘 숫자를 크게, 어제 하루와 나란히
  const cards = [
    { k: "✉️ 편지", n: today.letters, y: yest?.letters, big: true },
    { k: "📣 링크 공유", n: today.share, y: yest?.share, big: true },
    { k: "👀 친구가 링크 열기", n: today.open, y: yest?.open },
    { k: "🙋 가입", n: today.users, y: yest?.users },
  ];
  return (
    <section className="card admin-stats">
      <h1>📊 현황판</h1>
      <p className="sub">새로고침하면 지금 숫자로 바뀌어요 · 날짜는 한국 시간</p>
      <h2 className="as-today">오늘 <small>방문 {today.visit.toLocaleString()}번</small></h2>
      <dl className="as-cards">
        {cards.map((c) => (
          <div key={c.k} className={c.big ? "big" : undefined}>
            <dt>{c.k}</dt>
            <dd>{c.n.toLocaleString()}{c.y !== undefined && <small className={c.n >= c.y ? "up" : "down"}>어제 하루 {c.y.toLocaleString()}</small>}</dd>
          </div>
        ))}
      </dl>
      <p className="as-total">전체 · 편지 <b>{s.letters.toLocaleString()}</b> · 회원 <b>{s.users.toLocaleString()}</b> · 트리 <b>{s.trees.toLocaleString()}</b></p>

      <h2>최근 7일</h2>
      <table className="as-week">
        <thead><tr><th scope="col">날짜</th><th scope="col">편지</th><th scope="col">공유</th><th scope="col">가입</th></tr></thead>
        <tbody>
          {s.days.map((d, i) => (
            <tr key={d.day}>
              <th scope="row">{i === 0 ? "오늘" : `${+d.day.slice(5, 7)}/${+d.day.slice(8)}`}</th>
              <td><i className="l" style={{ width: `${(d.letters / max) * 45}%` }} />{d.letters}</td>
              <td><i className="s" style={{ width: `${(d.share / max) * 45}%` }} />{d.share}</td>
              <td>{d.users}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>무엇에 관심 있나요 <small>최근 7일</small></h2>
      {visits ? (<>
        <p className="as-note">방문 <b>{visits.toLocaleString()}번</b> · 한 번에 평균 <b>{time(totalSec / visits)}</b> 머물러요</p>
        <table className="as-act">
          <thead><tr><th scope="col">해 본 일</th><th scope="col">방문 중 비율</th></tr></thead>
          <tbody>
            {acts.map((a) => (
              <tr key={a.name}><th scope="row">{a.name}</th><td><i className="u" style={{ width: `${Math.min(1, a.n / visits) * 55}%` }} />{pct(a.n, visits)}</td></tr>
            ))}
          </tbody>
        </table>
        <table className="as-link">
          <thead><tr><th scope="col">화면</th><th scope="col">본 횟수</th><th scope="col">평균 시간</th></tr></thead>
          <tbody>
            {screens.map((x) => <tr key={x.name}><th scope="row">{x.name}</th><td>{x.views.toLocaleString()}</td><td>{x.views ? time(x.sec / x.views) : "-"}</td></tr>)}
          </tbody>
        </table>
        <ul className="as-stay">
          {STAYS.map((x) => <li key={x}>{x < 60 ? `${x}초` : `${x / 60}분`} 넘게 머문 방문 <b>{pct(v(`stay:${x}`), visits)}</b></li>)}
        </ul>
      </>) : <p className="as-note">아직 쌓인 기록이 없어요.</p>}
      <p className="as-note">화면을 켜 두고 1분 동안 안 만지면 시간을 멈춰요. 운영자로 로그인하고 본 건 안 세요.</p>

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
