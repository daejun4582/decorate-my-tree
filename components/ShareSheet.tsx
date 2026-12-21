"use client";
// 내 트리 링크 보내기 — 카톡·인스타를 크게, 링크 복사·문자·다른 앱·QR 은 작게
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { loadKakao, sendKakao } from "@/lib/kakaoShare";
import { track } from "@/lib/track";
import { makeStory, type StoryStyle } from "@/lib/treeShot";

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

export default function ShareSheet({ url, title, text, owner, onClose, onShared: tellShared, onToast, quest }: Props) {
  const [qr, setQr] = useState("");
  const [canNative, setCanNative] = useState(false);
  const [sent, setSent] = useState(false);
  const [insta, setInsta] = useState(false);
  const onShared = () => { setSent(true); tellShared?.(); };

  useEffect(() => {
    loadKakao();
    setCanNative(typeof navigator !== "undefined" && !!navigator.share);
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#2a1f2e", light: "#ffffff" } }).then(setQr).catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [url, onClose]);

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
    <div className="modal-bg" onClick={onClose}>
      <div className="modal share-sheet" role="dialog" aria-label="내 트리 링크 보내기" onClick={(e) => e.stopPropagation()}>
        {insta ? <InstaStory url={url} owner={owner} onBack={() => setInsta(false)} onShared={onShared} onToast={onToast} /> : (<>
          <h2>💌 내 트리 링크 보내기</h2>
          {quest ? (
            <div className="share-guide" role="status">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={String(sent)} src="/malang/mochi_hat.webp" alt="" />
              <span>{sent ? "보냈다! 아래 ‘다 보냈어요’를 누르면 선물을 줄게요 🎁" : "이제 링크만 보내면 끝! 아래에서 하나만 골라 친구에게 보내면 돼요"}</span>
            </div>
          ) : <p className="note">친구가 링크로 들어와서 편지를 달아 줘요. 링크를 처음 보내면 말랑 친구 3명도 놀러 와요!</p>}
          <div className="share-main">
            <button className="share-btn kakao" onClick={kakao}><span>💬</span>카카오톡</button>
            <button className="share-btn insta" onClick={() => { track.act("insta"); setInsta(true); }}><span>📸</span>인스타 스토리</button>
          </div>
          <div className="share-grid">
            <button className="share-btn" onClick={() => copy()}><span>🔗</span>링크 복사</button>
            <button className="share-btn" onClick={sms}><span>✉️</span>문자</button>
            {canNative && <button className="share-btn" onClick={native}><span>⋯</span>다른 앱</button>}
          </div>
          {qr && (
            <details className="share-more">
              <summary>QR 코드로 보여 주기</summary>
              <div className="share-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="내 트리 QR 코드" width={130} height={130} />
                <div>
                  <p className="note">친구 폰 카메라로 찍으면 바로 들어와요.</p>
                  <a className="btn small ghost" href={qr} download="my-tree-qr.png" onClick={() => onShared()}>QR 저장하기</a>
                </div>
              </div>
            </details>
          )}
          <button className={`btn block ${sent ? "green" : "ghost"}`} onClick={onClose}>{sent ? "✓ 다 보냈어요" : "닫기"}</button>
        </>)}
      </div>
    </div>
  );
}

/** 인스타는 웹에서 바로 올릴 수 없어서: 그림을 공유창으로 넘기고, 링크는 미리 복사해 둬요 */
const STYLES: { id: StoryStyle; name: string }[] = [{ id: "mood", name: "편지 그림" }, { id: "tree", name: "내 트리 사진" }];
type Pic = { file: File; src: string } | "failed";

function InstaStory({ url, owner, onBack, onShared, onToast }: Pick<Props, "url" | "owner" | "onToast"> & { onBack: () => void; onShared: () => void }) {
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

  const copyLink = () => navigator.clipboard?.writeText(url).then(() => setCopied(true)).catch(() => {});
  const send = async () => {
    void copyLink(); // 공유창이 뜨기 전에 먼저 (스토리에서 붙여넣기만 하면 되게)
    if (!canShare) { onShared(); onToast?.("🔗 링크를 복사했어요! 그림을 저장해서 올려 주세요"); return; }
    try { await navigator.share({ files: [ready!.file] }); onShared(); } catch { /* 보내지 않고 닫았어요 */ }
  };

  return (<>
    <button type="button" className="share-back" onClick={onBack}>← 뒤로</button>
    <h2>📸 인스타 스토리</h2>
    <div className="insta-tabs" role="group" aria-label="그림 고르기">
      {STYLES.map((x) => <button key={x.id} type="button" className={style === x.id ? "on" : ""} aria-pressed={style === x.id} onClick={() => setStyle(x.id)}>{x.name}</button>)}
    </div>
    <div className="insta-row">
      <div className="insta-pic">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {ready ? <img src={ready.src} alt={`${STYLES.find((x) => x.id === style)!.name} 미리보기`} /> : <span>{pic ? "그림을 만들지 못했어요" : "그림 만드는 중..."}</span>}
      </div>
      <ol>
        <li>{canShare ? <>아래 버튼을 누르고 <b>인스타그램 → 스토리</b>를 골라요</> : <>그림을 <b>꾹 눌러 저장</b>하고 스토리에 올려요</>}</li>
        <li>스토리 화면 위쪽 <b>스티커 → 링크</b>를 눌러요</li>
        <li>URL 칸에 <b>붙여넣기</b> 하면 끝! 링크는 자동으로 복사돼요</li>
      </ol>
    </div>
    <button className="btn block insta-go" onClick={send} disabled={!pic}>{!pic ? "그림 만드는 중..." : canShare ? "📸 인스타로 보내기" : "🔗 링크 복사하기"}</button>
    {!canShare && ready && <a className="btn block ghost" href={ready.src} download={ready.file.name}>그림 저장하기</a>}
    {copied && <p className="note" role="status">✓ 내 트리 링크를 복사했어요. DM 으로 보낼 땐 붙여넣기만 하면 돼요</p>}
  </>);
}
