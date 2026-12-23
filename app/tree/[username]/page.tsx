"use client";
// 트리 보기 + 편지 달기 화면 (메리 트리스마스 · "내 트리를 꾸며조!" 링크를 누르면 열리는 곳)
import Link from "next/link";
import { siteOrigin } from "@/lib/site";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import TreeScene from "@/components/TreeScene";
import ModelThumb from "@/components/ModelThumb";
import { LETTER_ORNAMENTS } from "@/lib/ornaments";
import { LETTER_SIZES } from "@/lib/types";
import { SANTA_ID } from "@/lib/santa";
import { pushRecent } from "@/lib/recent";
import { track } from "@/lib/track";
import { malangBus, useMalangMine, useMalangShared, type ReplyAsk } from "@/lib/malangBus";
import { QuestSteps } from "@/components/MalangQuest";
import MissionButton from "@/components/MissionBook";
import TreeMenu from "@/components/TreeMenu";
import ShareSheet from "@/components/ShareSheet";
import { PAPERS, getPaper } from "@/lib/papers";
import type { PublicLetter, TreeConfig } from "@/lib/types";

type Data = {
  owner: { username: string; nickname: string; hasTree: boolean };
  isOwner: boolean;
  canRead: boolean;
  openDate: string;
  tree: TreeConfig;
  letters: PublicLetter[];
};

const dDay = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));

/** 운영자 현황판용 횟수만 올려요 (누구인지는 안 보내요). 실패해도 괜찮아요 */
const count = (key: "share" | "open" | "letter") =>
  void fetch("/api/stat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }), keepalive: true }).catch(() => {});
const refKey = (username: string) => `refOpen:${username}`;

export default function TreePage() {
  const { username } = useParams<{ username: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [writing, setWriting] = useState(false);
  const [reading, setReading] = useState<PublicLetter | null>(null);
  const [inbox, setInbox] = useState(false);
  const [toast, setToast] = useState("");
  const [touched, setTouched] = useState(false); // 트리를 만져 봤으면 휴대폰에선 아래 안내를 치워요

  const [friend, setFriend] = useState<{ loggedIn: boolean; saved: boolean }>({ loggedIn: false, saved: false });

  // 로그인했으면 이 트리가 내 친구인지 확인
  const loadFriend = useCallback(async () => {
    const res = await fetch("/api/friends", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setFriend({ loggedIn: false, saved: false });
    const { friends } = await res.json();
    setFriend({ loggedIn: true, saved: friends.some((f: { username: string; saved: boolean }) => f.username === username && f.saved) });
  }, [username]);
  useEffect(() => void loadFriend(), [loadFriend]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/tree/${username}`).catch(() => null);
    if (res?.status === 404) return setNotFound(true);
    const d = res?.ok ? await res.json().catch(() => null) : null;
    setFailed(!d); // 인터넷이 끊긴 걸 '없는 트리'라고 하지 않게
    if (d) setData(d);
  }, [username]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!data || data.isOwner) return;
    pushRecent({ username: data.owner.username, nickname: data.owner.nickname });
    // 주인이 보낸 링크(?ref=)로 들어왔으면 한 번만 세요 (새로고침은 안 세요)
    if (!new URLSearchParams(location.search).has("ref")) return;
    try {
      if (sessionStorage.getItem(refKey(data.owner.username))) return;
      sessionStorage.setItem(refKey(data.owner.username), "1");
    } catch { return; }
    count("open");
  }, [data]);

  // 말랑 비서에게 지금 트리 정보를 알려 줘요 (말풍선·버튼에 써요)
  useEffect(() => {
    if (!data) return;
    malangBus.setTree({
      ownerNickname: data.owner.nickname,
      isOwner: data.isOwner,
      letterCount: data.letters.filter((l) => l.id !== SANTA_ID).length,
      canRead: data.canRead,
      dday: dDay(data.openDate),
      onWrite: () => setWriting(true),
      onShare: () => void shareRef.current(),
      onInbox: () => setInbox(true),
    });
  }, [data]);
  useEffect(() => () => malangBus.setTree(null), []);
  const everShared = useMalangShared();
  const mine = useMalangMine();
  const replies = mine?.replies ?? []; // 내 답장을 기다리는 친구
  useEffect(() => { if (writing) track.act("write"); }, [writing]);
  const shareRef = useRef<() => Promise<void>>(async () => {});

  async function toggleFriend() {
    if (!friend.loggedIn) return flash("로그인하면 친구를 저장할 수 있어요 🙂");
    const res = await (friend.saved
      ? fetch(`/api/friends?username=${encodeURIComponent(username)}`, { method: "DELETE" })
      : fetch("/api/friends", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username }) })).catch(() => null);
    if (!res?.ok) return flash((await res?.json().catch(() => null))?.error ?? "연결이 잘 안 돼요. 다시 해 주세요.");
    setFriend({ loggedIn: true, saved: !friend.saved });
    malangBus.refresh();
    flash(friend.saved ? "친구 목록에서 뺐어요" : "⭐ 친구 목록에 추가했어요!");
  }

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  // 링크 보내기 → 공유창 (카톡·문자·링크 복사·QR)
  const [sharing, setSharing] = useState(false);
  async function share() { setSharing(true); }
  const shareUrl = typeof window === "undefined" ? "" : `${siteOrigin()}/tree/${username}${data?.isOwner ? `?ref=${encodeURIComponent(username)}` : ""}`; // 내 링크엔 ref → '친구 데려오기' 미션
  const sharedRef = useRef<Promise<unknown> | null>(null);
  const markShared = () => {
    if (!data?.isOwner) return;
    count("share");
    sharedRef.current = fetch("/api/malang", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shared: true }) })
      .catch(() => {});
  };
  // 공유창을 닫으면 말랑이가 받은 선물과 다음 할 일을 알려 줘요
  const closeShare = useCallback(() => {
    setSharing(false);
    void sharedRef.current?.then(() => malangBus.did({ kind: "shared" }));
    sharedRef.current = null;
  }, []);
  // '답장 쓰기'를 누르고 왔으면(?write=1) 편지 쓰기 창을 바로 열어요
  const [replying, setReplying] = useState(false);
  const isGuest = !!data && !data.isOwner;
  useEffect(() => {
    if (!isGuest || !new URLSearchParams(location.search).has("write")) return;
    setReplying(true); setWriting(true);
    window.history.replaceState(null, "", location.pathname);
  }, [isGuest]);
  // 다른 화면에서 '편지함 보기'를 누르고 왔으면(?inbox=1) 편지함을 바로 열어요
  // 다른 화면에서 '링크 보내기'를 누르고 왔으면(?share=1) 공유창을 바로 열어요
  const isMine = !!data?.isOwner;
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (!isMine || !(q.has("share") || q.has("inbox"))) return;
    if (q.has("inbox")) setInbox(true); else setSharing(true);
    window.history.replaceState(null, "", location.pathname);
  }, [isMine]);

  shareRef.current = share;

  if (notFound)
    return (
      <main className="center" style={{ textAlign: "center" }}>
        <div>
          <h1 style={{ fontSize: 32, marginBottom: 12 }}>🎄 없는 트리예요</h1>
          <Link className="btn" href="/">처음으로</Link>
        </div>
      </main>
    );
  if (!data && failed)
    return (
      <main className="center" style={{ textAlign: "center" }}>
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 12 }}>트리를 불러오지 못했어요</h1>
          <button className="btn" onClick={() => { setFailed(false); void load(); }}>다시 불러오기</button>
        </div>
      </main>
    );
  if (!data) return <main className="center">트리 불러오는 중... 🎄</main>;

  const { owner, isOwner, canRead, tree, letters } = data;
  const doneOf = (l: PublicLetter) => (isOwner ? mine?.replied.find((r) => r.letterId === l.id) : undefined); // 답장을 써 준 편지
  const maybeOf = (l: PublicLetter) => (isOwner ? mine?.maybe.find((r) => r.letterId === l.id) : undefined); // 이름이 같은 회원을 찾은 편지
  const canReply = replies.length + (mine?.maybe.length ?? 0);
  const rank = (l: PublicLetter) => (askOf(l) ? 2 : maybeOf(l) ? 1 : 0);
  const askOf = (l: PublicLetter) => (isOwner ? replies.find((r) => r.letterId === l.id) : undefined); // 이 편지를 쓴 친구가 답장을 기다리는지
  const showCount = isOwner || !tree.hideCount;
  const dd = dDay(data.openDate);
  const questing = isOwner && everShared === false; // 마지막 미션(링크 보내기)이 남았어요

  return (
    <main className="stage" onPointerDown={(e) => { if ((e.target as HTMLElement).tagName === "CANVAS") { setTouched(true); track.act("spin"); } }}>
      <TreeScene tree={tree} letters={letters} mode="view" onLetterClick={(l) => { track.act("letter"); setReading(l); }} />

      <header className="topbar">
        <div>
          <h1>{tree.title}</h1>
          <div className="meta">
            <span className="only-wide">
              {showCount ? <>💌 편지 <b>{letters.length}</b>통이 달렸어요</> : <>💌 {owner.nickname}에게 편지를 달아주세요</>}
              {!canRead && <> · 🎄 D-{dd}</>}
            </span>
            <span className="only-phone">
              {showCount ? <>💌 <b>{letters.length}</b>통</> : <>💌 편지를 달아 주세요</>}
              {!canRead && <> · 🎄 D-{dd}</>}
            </span>
          </div>
          {isOwner && <div className="only-wide"><MissionButton /></div>}
        </div>
        {/* 휴대폰에선 꼭 필요한 버튼 하나만 밖에 두고 나머지는 ☰ 안에 (only-wide / only-phone) */}
        <div className="actions">
          {isOwner ? (
            <>
              <Link className="btn small ghost only-wide" href="/edit">🎨 꾸미기</Link>
              <Link className="btn small ghost only-wide" href="/friends">🔍 친구 찾기</Link>
              <button className="btn small ghost" onClick={() => setInbox(true)}>📬 편지함{canReply > 0 && <span className="reply-dot" aria-label={`답장할 수 있는 친구 ${canReply}명`}>{canReply}</span>}</button>
              <Link className="btn small ghost only-wide" href="/account">👤 내 계정</Link>
              <TreeMenu>
                <MissionButton />
                <Link href="/edit">🎨 트리 꾸미기</Link>
                <Link href="/friends">🔍 친구 찾기</Link>
                <Link href="/account">👤 내 계정</Link>
              </TreeMenu>
            </>
          ) : (
            <>
              <button className="btn small ghost only-wide" onClick={toggleFriend} aria-pressed={friend.saved}>
                {friend.saved ? "★ 내 친구" : "⭐ 친구 추가"}
              </button>
              <Link className="btn small ghost only-wide" href="/friends">🔍 친구 찾기</Link>
              {mine?.metrics.tree ? <Link className="btn small ghost" href={`/tree/${mine.user}`}>🏠 내 트리</Link> : <Link className="btn small ghost" href="/edit">🎄 나도 만들기</Link>}
              <TreeMenu>
                <button type="button" onClick={toggleFriend} aria-pressed={friend.saved}>{friend.saved ? "★ 내 친구 (누르면 빼기)" : "⭐ 친구 추가"}</button>
                <Link href="/friends">🔍 친구 찾기</Link>
              </TreeMenu>
            </>
          )}
        </div>
      </header>

      <footer className="bottombar">
        {questing ? <QuestSteps done={2} /> : (
          <div className={`hint ${touched ? "seen" : ""}`}>
            {isOwner
              ? canRead ? "🎅 메리 크리스마스! 편지를 눌러 읽어보세요" : `편지는 크리스마스(D-${dd})에 열어볼 수 있어요`
              : <><span className="only-mouse">장식에 마우스를 올려보세요 · 드래그해서 돌려보기</span><span className="only-touch">장식을 눌러보세요 · 손가락으로 밀어서 돌려보기</span></>}
          </div>
        )}
        {isOwner ? (
          <button className={`btn ${questing ? "quest-pulse" : ""}`} onClick={share}>🔗 내 트리 링크 보내기</button>
        ) : (
          <button className="btn" onClick={() => setWriting(true)}>💌 편지 달기</button>
        )}
      </footer>

      {writing && (
        <WriteLetter
          to={owner.nickname}
          username={owner.username}
          replying={replying || replies.some((r) => r.username === owner.username)}
          onClose={() => setWriting(false)}
          onDone={async (reply) => {
            setWriting(false);
            flash("💌 편지를 달았어요!");
            try { if (sessionStorage.getItem(refKey(owner.username))) count("letter"); } catch { /* 괜찮아요 */ }
            if (track.fromInsta()) track.act("iletter");
            await load();
            malangBus.did({ kind: "wrote", to: owner.nickname, user: owner.username, reply }); // 말랑이가 선물과 다음 할 일을 알려 줘요
          }}
        />
      )}

      {sharing && (
        <ShareSheet
          url={shareUrl}
          title="메리 트리스마스 🎄"
          text={`${owner.nickname}의 크리스마스 트리에 편지를 달아줘! 💌`}
          owner={owner}
          onClose={closeShare}
          onShared={markShared}
          onToast={flash}
          quest={questing}
        />
      )}

      {reading && <ReadLetter letter={reading} ask={askOf(reading)} done={doneOf(reading)} maybe={maybeOf(reading)} me={owner.username}
        onSkip={(u) => void fetch(`/api/friends?reply=${encodeURIComponent(u)}`, { method: "DELETE" }).then(() => malangBus.refresh()).catch(() => {})}
        isOwner={isOwner} canRead={canRead} to={owner.nickname} dd={dd} onClose={() => setReading(null)}
        onWrite={() => { track.act("peekwrite"); setReading(null); setWriting(true); }}
        onDelete={async () => {
          if (!confirm(`${reading.from}님의 편지를 지울까요? 되돌릴 수 없어요.`)) return;
          const res = await fetch(`/api/letters/${owner.username}?id=${encodeURIComponent(reading.id)}`, { method: "DELETE" }).catch(() => null);
          if (!res?.ok && res?.status !== 404) return flash((await res?.json().catch(() => null))?.error ?? "연결이 잘 안 돼요. 다시 해 주세요.");
          setReading(null); flash("편지를 지웠어요"); await load();
        }} />}

      {inbox && (
        <div className="modal-bg" onClick={() => setInbox(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setInbox(false)} aria-label="닫기">×</button>
            <h2>📬 받은 편지 {letters.length}통</h2>
            {(canReply > 0 || !!mine?.replied.length) && (
              <p className="inbox-note">
                {replies.length > 0 ? <>💌 <b>{replies.length}명</b>이 답장을 기다려요</> : canReply > 0 ? <>💌 <b>{canReply}명</b>에게 답장할 수 있어요</> : "🎉 기다리던 친구에게 모두 답장했어요"}
                {canReply > 0 && !!mine?.replied.length && <> · 답장 완료 <b>{mine.replied.length}통</b></>}
              </p>
            )}
            {!letters.length && <p style={{ textAlign: "center", color: "var(--muted)" }}>아직 편지가 없어요. 링크를 친구에게 보내보세요!</p>}
            <ul className="letter-list">
              {/* 답장을 기다리는 친구의 편지를 먼저 */}
              {[...letters].sort((a, b) => rank(b) - rank(a)).map((l) => {
                const p = getPaper(l.paper), ask = askOf(l);
                return (
                  <li key={l.id}>
                    <button style={{ background: p.bg, color: p.ink }} onClick={() => { setInbox(false); setReading(l); }}>
                      {LETTER_ORNAMENTS.find((o) => o.key === l.ornament)?.file
                        ? <ModelThumb file={LETTER_ORNAMENTS.find((o) => o.key === l.ornament)!.file!} alt="" />
                        : <span style={{ fontSize: 22 }}>{p.emoji}</span>} <span className="who">From. {l.from}</span>
                    </button>
                    {ask && <Link className="reply-go" href={`/tree/${ask.username}?write=1`} aria-label={`${ask.nickname}님에게 답장 쓰기`} onClick={() => track.act("reply")}>답장 쓰기</Link>}
                    {!ask && maybeOf(l) && <button type="button" className="reply-go" onClick={() => { setInbox(false); setReading(l); }}>답장 쓰기</button>}
                    {!ask && doneOf(l) && <span className="reply-ok">✓ 답장 완료</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}

type Draft = { ornament: string | null; paper: string; size: number; from: string; memo: string };
function readDraft(key: string): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return d && typeof d.memo === "string" && typeof d.from === "string" ? d : null;
  } catch { return null; }
}

// ── 편지 쓰기 (학생 아이디어: 이미지(장식) 고르기 + 이름 + 메모, 셋 다 써야 통과) ──
function WriteLetter({ to, username, replying, onClose, onDone }: { to: string; username: string; replying: boolean; onClose: () => void; onDone: (reply: boolean) => void }) {
  // 쓰던 편지는 이 탭에 잠깐 저장해요 → 창을 닫거나 새로고침해도 이어서 쓸 수 있어요
  const draftKey = `letterDraft:${username}`;
  const [draft] = useState(() => readDraft(draftKey));
  const [ornament, setOrnament] = useState<string | null>(draft?.ornament ?? null);
  const [paper, setPaper] = useState(draft?.paper ?? PAPERS[0].id);
  const [size, setSize] = useState(draft?.size ?? 1);
  const [from, setFrom] = useState(draft?.from ?? "");
  const [memo, setMemo] = useState(draft?.memo ?? "");
  useEffect(() => {
    try {
      if (memo.trim() || ornament) sessionStorage.setItem(draftKey, JSON.stringify({ ornament, paper, size, from, memo }));
      else sessionStorage.removeItem(draftKey);
    } catch { /* 저장이 막힌 브라우저 */ }
  }, [draftKey, ornament, paper, size, from, memo]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const p = getPaper(paper);
  const orn = LETTER_ORNAMENTS.find((o) => o.key === ornament);

  // 로그인한 친구면 이름을 미리 채워줘요
  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((d) => { if (d.user) { setFrom((f) => f || d.user.nickname); setMe(d.user.nickname); } }).catch(() => {});
  }, []);
  // 답장 받기: 내 트리를 알려 주는 거라, 이름을 내 닉네임과 다르게 바꾸면(몰래 쓰기) 저절로 꺼져요
  const [me, setMe] = useState<string | null>(null);
  const [replyPick, setReplyPick] = useState<boolean | null>(null);
  const reply = !!me && !replying && (replyPick ?? from.trim() === me);

  async function submit() {
    if (!ornament || !from.trim() || !memo.trim()) return setError("셋다 작성하세요!!!");
    setBusy(true);
    const res = await fetch(`/api/letters/${username}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ornament, paper, from, memo, size, reply }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError((await res?.json().catch(() => null))?.error ?? "연결이 잘 안 돼요. 쓴 편지는 그대로 있으니 다시 눌러 주세요.");
    try { sessionStorage.removeItem(draftKey); } catch { /* 괜찮아요 */ }
    onDone(reply);
  }

  return (
    // 쓰던 게 있으면 바깥을 잘못 눌러도 안 닫혀요 (× 로만 닫기)
    <div className="modal-bg" onClick={memo.trim() ? undefined : onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="닫기">×</button>
        <h2>💌 {to}의 트리에 편지 달기</h2>
        {!!draft?.memo && <p className="draft-note">쓰던 편지를 이어서 쓸 수 있어요 ✏️</p>}

        <h3 className="step"><b>1</b> 어떤 장식으로 달까요?</h3>
        <div className="palette scroll ornaments">
          {LETTER_ORNAMENTS.map((o) => (
            <button key={o.key} title={o.name} className={ornament === o.key ? "on" : ""} onClick={() => { setOrnament(o.key); setError(""); }}>
              {o.file ? <ModelThumb file={o.file} alt={o.name} /> : <span className="e">🎄</span>}
              {o.name}
            </button>
          ))}
        </div>

        <div className="size-row" role="group" aria-label="장식 크기">
          <span>크기</span>
          {LETTER_SIZES.map((x) => (
            <button key={x.value} className={size === x.value ? "on" : ""} onClick={() => setSize(x.value)}>
              <i style={{ width: 10 * x.value + 6, height: 10 * x.value + 6 }} />{x.label}
            </button>
          ))}
        </div>

        <h3 className="step"><b>2</b> 편지 쓰기</h3>
        <div className="letter-paper" style={{ background: p.image ? `url(${p.image}) center/cover` : p.bg, color: p.ink }}>
          <span className="stamp">{orn?.file ? <ModelThumb file={orn.file} alt={orn.name} /> : p.emoji}</span>
          <div className="to">To. {to}</div>
          <label className="field">
            <span style={{ color: "inherit", opacity: 0.7 }}>내 이름</span>
            <input className="input" value={from} maxLength={20} onChange={(e) => setFrom(e.target.value)} placeholder="이름을 써주세요" />
          </label>
          <label className="field" style={{ marginBottom: 0 }}>
            <span style={{ color: "inherit", opacity: 0.7 }}>메모</span>
            <textarea className="textarea" value={memo} maxLength={500} onChange={(e) => setMemo(e.target.value)} placeholder="메리 크리스마스! 🎄" />
          </label>
          <div style={{ textAlign: "right", fontSize: 12, opacity: 0.6, marginTop: 4 }}>{memo.length}/500</div>
        </div>

        <div className="paper-row" aria-label="편지지 고르기">
          <span>편지지</span>
          {PAPERS.map((x) => (
            <button
              key={x.id}
              title={x.name}
              className={paper === x.id ? "on" : ""}
              style={{ background: x.image ? `url(${x.image}) center/cover` : x.bg }}
              onClick={() => setPaper(x.id)}
            >
              {x.emoji}
            </button>
          ))}
        </div>

        {me && !replying && (
          <label className="reply-ask">
            <input type="checkbox" checked={reply} onChange={(e) => setReplyPick(e.target.checked)} />
            <span>답장 받기<small>{to}님에게 내 닉네임과 트리를 알려 줘요</small></span>
          </label>
        )}
        {error && <p className="error" style={{ fontSize: 18, marginTop: 12 }}>{error}</p>}
        <button className="btn block" style={{ marginTop: 14 }} onClick={submit} disabled={busy}>
          {busy ? "다는 중..." : orn ? `🎄 '${orn.name}'(으)로 트리에 달기` : "🎄 트리에 달기"}
        </button>
      </div>
    </div>
  );
}

function ReadLetter({ letter, ask, done, maybe, me, onSkip, isOwner, canRead, to, dd, onClose, onWrite, onDelete }: { letter: PublicLetter; ask?: ReplyAsk; done?: ReplyAsk; maybe?: ReplyAsk; me: string; onSkip: (username: string) => void; isOwner: boolean; canRead: boolean; to: string; dd: number; onClose: () => void; onWrite: () => void; onDelete: () => void }) {
  const p = getPaper(letter.paper);
  const orn = LETTER_ORNAMENTS.find((o) => o.key === letter.ornament);
  const router = useRouter();
  const [matching, setMatching] = useState(false);
  /** 이름이 같은 회원이 그 친구가 맞는지 고르기 */
  const match = async (yes: boolean) => {
    if (!maybe || matching) return;
    setMatching(true);
    const u = maybe.username;
    const r = await (yes
      ? fetch("/api/friends", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ match: u }) })
      : fetch(`/api/friends?match=${encodeURIComponent(u)}`, { method: "DELETE" })).catch(() => null);
    setMatching(false);
    if (!r?.ok) return malangBus.say("연결이 잘 안 돼요. 다시 눌러 주세요");
    if (!yes) return malangBus.refresh();
    track.act("reply");
    try { const k = `malangReplySeen:${me}`; localStorage.setItem(k, JSON.stringify([...JSON.parse(localStorage.getItem(k) ?? "[]"), u])); } catch { /* 괜찮아요 */ } // 방금 직접 골랐으니 큰 창으로 또 묻지 않아요
    router.push(`/tree/${u}?write=1`);
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal reading" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="닫기">×</button>
        <div className="letter-paper" style={{ background: p.image ? `url(${p.image}) center/cover` : p.bg, color: p.ink }}>
          <span className="stamp">{orn?.file ? <ModelThumb file={orn.file} alt={orn.name} /> : p.emoji}</span>
          <div className="to">To. {to}</div>
          <div className="memo">
            {letter.memo
              ? letter.memo
              : isOwner && !canRead
                ? `🔒 이 편지는 크리스마스에 열어볼 수 있어요!\n\n조금만 기다려요 (D-${dd})`
                : "🔒 편지 내용은 트리 주인만 볼 수 있어요."}
          </div>
          <div className="from">From. {letter.from || "비밀 🤫"}</div>
        </div>
        {!isOwner && (
          <div className="peek-write">
            <p>{to}님에게 한마디 남겨 볼까요?<br />가입 없이 바로 쓸 수 있어요</p>
            <button type="button" className="btn block" onClick={onWrite}>💌 나도 편지 달기</button>
          </div>
        )}
        {ask && (
          <div className="peek-write">
            <p>{ask.nickname}님이 답장을 기다려요</p>
            <Link className="btn block" href={`/tree/${ask.username}?write=1`} onClick={() => track.act("reply")}>💌 답장 쓰기</Link>
            <button type="button" className="letter-del" onClick={() => onSkip(ask.username)}>답장은 안 쓸래요</button>
          </div>
        )}
        {!ask && maybe && (
          <div className="peek-write">
            <p>이름이 같은 트리를 찾았어요. 이 친구가 맞나요?</p>
            <Link className="match-tree" href={`/tree/${maybe.username}`} target="_blank">🎄 <b>{maybe.nickname}</b> <small>@{maybe.username}</small><span>트리 보기 ↗</span></Link>
            <button type="button" className="btn block" disabled={matching} onClick={() => void match(true)}>💌 맞아요, 답장 쓰기</button>
            <button type="button" className="letter-del" disabled={matching} onClick={() => void match(false)}>다른 사람이에요</button>
          </div>
        )}
        {!ask && done && (
          <div className="peek-write">
            <p className="reply-sent">✓ {done.nickname}님에게 답장했어요</p>
            <Link className="btn small ghost dark" href={`/tree/${done.username}`}>🎄 {done.nickname}님 트리 보기</Link>
          </div>
        )}
        {isOwner && letter.id !== SANTA_ID && <button type="button" className="letter-del" onClick={onDelete}>이 편지 지우기</button>}
      </div>
    </div>
  );
}
