"use client";
// 내 트리 링크 보내기 — 카톡·문자·링크 복사·QR 을 한 곳에서
import { useEffect, useState } from "react";
import QRCode from "qrcode";

type Props = {
  url: string;
  title: string;
  text: string;
  onClose: () => void;
  /** 어떤 방법이든 보냈을 때 (말랑 '공유하기' 미션) */
  onShared?: () => void;
  onToast?: (msg: string) => void;
  /** 처음 보내는 거예요 → 말랑이가 옆에서 설명해 줘요 */
  quest?: boolean;
};

export default function ShareSheet({ url, title, text, onClose, onShared: tellShared, onToast, quest }: Props) {
  const [qr, setQr] = useState("");
  const [canNative, setCanNative] = useState(false);
  const [sent, setSent] = useState(false);
  const onShared = () => { setSent(true); tellShared?.(); };

  useEffect(() => {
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
  // 카톡: 폰에선 기본 공유창(카톡이 보여요), 컴퓨터에선 복사해서 카톡에 붙여넣기
  const kakao = async () => {
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); onShared(); onClose(); return; } catch { return; }
    }
    await copy("🔗 복사했어요! 카카오톡 대화창에 붙여넣기 해 주세요");
  };
  const sms = () => {
    onShared();
    location.href = `sms:?&body=${encodeURIComponent(`${text} ${url}`)}`;
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal share-sheet" role="dialog" aria-label="내 트리 링크 보내기" onClick={(e) => e.stopPropagation()}>
        <h2>💌 내 트리 링크 보내기</h2>
        {quest ? (
          <div className="share-guide" role="status">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={String(sent)} src="/malang/mochi_hat.webp" alt="" />
            <span>{sent ? "보냈다! 아래 ‘다 보냈어요’를 누르면 선물을 줄게요 🎁" : "이제 링크만 보내면 끝! 아래에서 하나만 골라 친구에게 보내면 돼요"}</span>
          </div>
        ) : <p className="note">친구가 링크로 들어와서 편지를 달아 줘요. 링크를 처음 보내면 말랑 친구 3명도 놀러 와요!</p>}
        <div className="share-grid">
          <button className="share-btn kakao" onClick={kakao}><span>💬</span>{canNative ? "카톡·다른 앱으로" : "카톡에 붙여넣기"}</button>
          <button className="share-btn" onClick={sms}><span>✉️</span>문자로</button>
          <button className="share-btn" onClick={() => copy()}><span>🔗</span>링크 복사</button>
        </div>
        {qr && (
          <div className="share-qr">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="내 트리 QR 코드" width={150} height={150} />
            <div>
              <b>QR 코드</b>
              <p className="note">친구 폰 카메라로 찍으면 바로 들어와요. 교실 화면에 띄우기 좋아요!</p>
              <a className="btn small ghost" href={qr} download="my-tree-qr.png" onClick={() => onShared()}>QR 저장하기</a>
            </div>
          </div>
        )}
        <div className="share-url">{url}</div>
        <button className={`btn block ${sent ? "green" : "ghost"}`} onClick={onClose}>{sent ? "✓ 다 보냈어요" : "닫기"}</button>
      </div>
    </div>
  );
}
