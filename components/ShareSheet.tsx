"use client";
// 내 트리 링크 보내기 — 위에는 내 트리 사진, 카톡·인스타를 크게, 나머지(링크 복사·문자·QR·다른 앱)는 작게
import { useEffect, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { loadKakao, sendKakao } from "@/lib/kakaoShare";
import { track } from "@/lib/track";
import { makeStory, treePhoto, type StoryStyle } from "@/lib/treeShot";

type Props = {
  url: string;
  title: string;
  text: string;
  owner: { username: string; nickname: string };
  onClose: () => void;
  /** 어떤 방법이든 보냈을 때 (말랑 '공유하기' 미션) */
  onShared?: () => void;
  onToast?: (msg: string) => void;
  /** 처음 보내는 거예요 → 말랑이가 옆에서 설명해 줘요 */
  quest?: boolean;
};

/** 아이콘 (24×24 선 그림) */
const Icon = ({ children, fill }: { children: ReactNode; fill?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill={fill ? "currentColor" : "none"} stroke={fill ? "none" : "currentColor"} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const ICONS = {
  talk: <Icon fill><path d="M12 3.6C6.7 3.6 2.4 7 2.4 11.2c0 2.7 1.8 5.1 4.5 6.4l-.9 3.2c-.1.4.3.7.6.5l3.9-2.6c.5.1 1 .1 1.5.1 5.3 0 9.6-3.4 9.6-7.6S17.3 3.6 12 3.6Z" /></Icon>,
  camera: <Icon><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M16.9 7.1h.01" /></Icon>,
  sms: <Icon><rect x="3" y="5" width="18" height="14" rx="3.5" /><path d="m4 7.5 8 6 8-6" /></Icon>,
  qr: <Icon><rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" /><rect x="4" y="14" width="6" height="6" rx="1.5" /><path d="M14 14h2v2M20 14v2M14 20h2M20 20h-.01" /></Icon>,
  more: <Icon><path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v4.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V13" /></Icon>,
  close: <Icon><path d="m6 6 12 12M18 6 6 18" /></Icon>,
  back: <Icon><path d="m14.5 5-7 7 7 7" /></Icon>,
  go: <Icon><path d="m9.5 5 7 7-7 7" /></Icon>,
};

export default function ShareSheet({ url, title, text, owner, onClose, onShared: tellShared, onToast, quest }: Props) {
  const [qr, setQr] = useState("");
  const [canNative, setCanNative] = useState(false);
  const [sent, setSent] = useState(false);
  const [insta, setInsta] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [photo, setPhoto] = useState("");
  const onShared = () => { setSent(true); tellShared?.(); };

  useEffect(() => {
    loadKakao();
    setCanNative(typeof navigator !== "undefined" && !!navigator.share);
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#2a1f2e", light: "#ffffff" } }).then(setQr).catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [url, onClose]);

  // 내 트리 사진: 바로 한 장, 편지 장식이 다 달린 뒤에 한 장 더
  useEffect(() => {
    const take = () => { const p = treePhoto(); if (p) setPhoto(p); };
    const ids = [30, 1600].map((ms) => setTimeout(take, ms));
    return () => ids.forEach(clearTimeout);
  }, []);

  const copy = async (msg = "🔗 링크를 복사했어요! 붙여넣기 해서 보내 주세요") => {
    try { await navigator.clipboard.writeText(`${text}\n${url}`); } catch { /* 복사가 막힌 브라우저 */ }
    onShared(); onToast?.(msg);
  };
  const native = async () => {
    try { await navigator.share({ title, text, url }); onShared(); } catch { /* 보내지 않고 닫았어요 */ }
  };
  // 카톡: 친구 고르는 화면을 바로 열어요. 카카오 키가 없거나 막히면 휴대폰 공유창 → 복사 순서로
  const kakao = async () => {
    track.act("kakao");
    if (sendKakao({ nickname: owner.nickname, url })) return onShared();
    if (canNative) return native();
    await copy("🔗 복사했어요! 카카오톡 대화창에 붙여넣기 해 주세요");
  };
  const sms = () => {
    onShared();
    location.href = `sms:?&body=${encodeURIComponent(`${text} ${url}`)}`;
  };

  return (
    <div className="modal-bg share-bg" onClick={onClose}>
      <div className="modal share-sheet" role="dialog" aria-modal="true" aria-label="내 트리 링크 보내기" onClick={(e) => e.stopPropagation()}>
        {insta ? <InstaStory url={url} owner={owner} onBack={() => setInsta(false)} onClose={onClose} onShared={onShared} onToast={onToast} /> : (<>
          <div className="share-hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={photo} alt="" />}
            <h2><small>{owner.nickname}의 트리에</small>친구를<br />초대해요</h2>
            <button type="button" className="share-x" aria-label="닫기" onClick={onClose}>{ICONS.close}</button>
          </div>
          <div className="share-body">
            {quest ? (
              <div className="share-guide" role="status">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={String(sent)} src="/malang/mochi_hat.webp" alt="" />
                <span>{sent ? "보냈다! 아래 ‘다 보냈어요’를 누르면 선물을 줄게요 🎁" : "이제 링크만 보내면 끝! 아래에서 하나만 골라 친구에게 보내면 돼요"}</span>
              </div>
            ) : <p className="share-lead">링크로 들어온 친구가 편지를 장식으로 달아 줘요</p>}

            <button type="button" className="share-app kakao" onClick={kakao}><i>{ICONS.talk}</i><span><b>카카오톡으로 보내기</b><small>친구나 단톡방에 바로 보내요</small></span>{ICONS.go}</button>
            <button type="button" className="share-app insta" onClick={() => { track.act("insta"); setInsta(true); }}><i>{ICONS.camera}</i><span><b>인스타 스토리에 올리기</b><small>내 이름이 들어간 그림을 만들어 드려요</small></span>{ICONS.go}</button>

            <div className="share-link">
              <span>{url.replace(/^https?:\/\//, "").replace(/\?.*$/, "")}</span>
              <button type="button" onClick={() => copy()}>링크 복사</button>
            </div>

            <div className="share-minis">
              <button type="button" onClick={sms}><i>{ICONS.sms}</i>문자</button>
              <button type="button" aria-expanded={showQr} onClick={() => setShowQr((v) => !v)}><i>{ICONS.qr}</i>QR 코드</button>
              {canNative && <button type="button" onClick={native}><i>{ICONS.more}</i>다른 앱</button>}
            </div>
            {showQr && qr && (
              <div className="share-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="내 트리 QR 코드" width={112} height={112} />
                <div>
                  <p>친구 폰 카메라로 찍으면 바로 들어와요</p>
                  <a href={qr} download="my-tree-qr.png" onClick={() => onShared()}>QR 저장하기</a>
                </div>
              </div>
            )}
            {sent && <button className="btn block green share-done" onClick={onClose}>✓ 다 보냈어요</button>}
          </div>
        </>)}
      </div>
    </div>
  );
}

/** 인스타는 웹에서 바로 올릴 수 없어서: 그림을 공유창으로 넘기고, 링크는 미리 복사해 둬요 */
const STYLES: { id: StoryStyle; name: string }[] = [{ id: "mood", name: "편지 그림" }, { id: "tree", name: "내 트리 사진" }];
type Pic = { file: File; src: string } | "failed";

function InstaStory({ url, owner, onBack, onClose, onShared, onToast }: Pick<Props, "url" | "owner" | "onToast"> & { onBack: () => void; onClose: () => void; onShared: () => void }) {
  const [style, setStyle] = useState<StoryStyle>("mood");
  const [pics, setPics] = useState<Partial<Record<StoryStyle, Pic>>>({});
  const [copied, setCopied] = useState(false);
  const pic = pics[style], ready = pic && pic !== "failed" ? pic : null;
  const canShare = !!ready && !!navigator.canShare?.({ files: [ready.file] });

  // 두 그림을 미리 만들어 둬요 (버튼을 누르는 순간 바로 공유창이 떠야 해서)
  useEffect(() => {
    let alive = true;
    const made: string[] = [];
    void (async () => {
      for (const { id } of STYLES) {
        const file = await makeStory(id, { ...owner, host: location.host }).catch(() => null);
        if (!alive) return;
        const src = file ? URL.createObjectURL(file) : "";
        if (src) made.push(src);
        setPics((p) => ({ ...p, [id]: file ? { file, src } : "failed" }));
      }
    })();
    return () => { alive = false; made.forEach((u) => URL.revokeObjectURL(u)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 스토리 링크엔 표시를 붙여요 → 인스타로 몇 명이 와서 편지·가입했는지 따로 셀 수 있어요
  const storyUrl = `${url}${url.includes("?") ? "&" : "?"}from=insta`;
  const copyLink = () => navigator.clipboard?.writeText(storyUrl).then(() => setCopied(true)).catch(() => {});
  const send = async () => {
    void copyLink(); // 공유창이 뜨기 전에 먼저 (스토리에서 붙여넣기만 하면 되게)
    if (!canShare) { onShared(); onToast?.("그림을 저장하고 링크도 복사했어요!"); return; }
    try { await navigator.share({ files: [ready!.file] }); onShared(); } catch { /* 보내지 않고 닫았어요 */ }
  };

  return (<>
    <div className="share-bar">
      <button type="button" aria-label="뒤로" onClick={onBack}>{ICONS.back}</button>
      <h2>인스타 스토리</h2>
      <button type="button" aria-label="닫기" onClick={onClose}>{ICONS.close}</button>
    </div>
    <div className="share-body">
      <div className="insta-pics" role="group" aria-label="올릴 그림 고르기">
        {STYLES.map((x) => {
          const p = pics[x.id];
          return (
            <button key={x.id} type="button" aria-pressed={style === x.id} onClick={() => setStyle(x.id)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="insta-pic">{p && p !== "failed" ? <img src={p.src} alt="" /> : p ? "만들지 못했어요" : "그리는 중..."}</span>
              {x.name}
            </button>
          );
        })}
      </div>
      <ol className="insta-steps">
        <li>{canShare ? <>아래 버튼을 누르고 <b>인스타그램 → 스토리</b> 고르기</> : <><b>그림 저장하기</b>를 누르고 스토리에 올리기</>}</li>
        <li>스토리 위쪽 <b>스티커 → 링크</b> 누르기</li>
        <li>URL 칸에 <b>붙여넣기</b> <small>링크는 자동으로 복사돼요</small></li>
      </ol>
      {canShare || !ready
        ? <button className="btn block insta-go" onClick={send} disabled={!ready}>{pic ? "인스타로 보내기" : "그림 그리는 중..."}</button>
        : <a className="btn block insta-go" href={ready.src} download={ready.file.name} onClick={send}>그림 저장하기</a>}
      {copied && <p className="share-lead" role="status">✓ 링크를 복사했어요. DM 에는 붙여넣기만 하면 돼요</p>}
    </div>
  </>);
}
