"use client";
// 트리 꾸미기 화면 — 가입 없이도 먼저 꾸밀 수 있어요. 저장할 때 가입하면, 돌아와서 꾸민 그대로 저장해요 (lib/guestTree.ts)
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import TreeScene, { type Tool } from "@/components/TreeScene";
import { QuestSteps } from "@/components/MalangQuest";
import KakaoButton from "@/components/KakaoButton";
import { clearGuestTree, readGuestTree, writeGuestTree } from "@/lib/guestTree";
import { track } from "@/lib/track";
import ModelThumb from "@/components/ModelThumb";
import { ASSETS, HAS_KAYKIT, PASTEL_TREE_KEY, TREE_MODELS, canToggleStar, usesOwnStar, type Category } from "@/lib/assets";
import { PASTEL_PALETTES, resolvePalette } from "@/lib/pastelTree";
import { ROOM_THEMES, getTheme } from "@/lib/themes";
import { TREE_SETS, applyTreeSet, matchTreeSet } from "@/lib/treeSets";
import { DEFAULT_TREE, openDate, sanitizeTree, toAbsoluteDecorations, type Decoration, type TreeConfig } from "@/lib/types";

// 트리 색은 KayKit 원래 색에 곱해져요 (흰색 = 원래 색)
const PRESETS: { name: string; patch: Partial<TreeConfig> }[] = [
  { name: "🌲 원래 색", patch: { treeColor: "#ffffff" } },
  { name: "🌸 핑크", patch: { treeColor: "#ffb0d0" } },
  { name: "❄️ 겨울왕국", patch: { treeColor: "#bfe6ff" } },
  { name: "✨ 골드", patch: { treeColor: "#ffd98a" } },
];

const deg = (rad: number) => Math.round((rad * 180) / Math.PI);
const rad = (d: number) => (d * Math.PI) / 180;
const wrapDeg = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
type Mode = "place" | "select" | "erase";

// 트리 주인은 바닥·방 소품만! 나무에 다는 장식은 친구들이 편지로 달아줘요
const TABS: { id: Category; label: string }[] = [
  { id: "floor", label: "🎁 트리 밑에" },
  { id: "room", label: "🛋️ 방 꾸미기" },
];

/** 저장 안 한 꾸미기. 그 사이 다른 기기에서 저장해서 바탕이 달라졌으면 쓰지 않아요 */
function readTreeDraft(key: string, base: string): TreeConfig | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? "null");
    return d?.base === base && Array.isArray(d.tree?.decorations) ? sanitizeTree(d.tree) : null;
  } catch { return null; }
}

export default function EditPage() {
  const router = useRouter();
  const [tree, setTree] = useState<TreeConfig | null>(null);
  const [me, setMe] = useState<{ username: string; nickname: string; hasTree: boolean } | null>(null);
  const firstKey = Object.keys(ASSETS)[0];
  const ownerCats: Category[] = HAS_KAYKIT ? ["floor", "room"] : ["ornament", "floor"];
  const [tab, setTab] = useState<Category>(ownerCats[0]);
  const [assetType, setAssetType] = useState(
    Object.keys(ASSETS).find((k) => ASSETS[k].category === ownerCats[0] && k.startsWith("present")) ??
      Object.keys(ASSETS).find((k) => ASSETS[k].category === ownerCats[0]) ?? firstKey,
  );
  const [assetColor, setAssetColor] = useState("#ffffff");
  const [assetScale, setAssetScale] = useState(1);
  const [mode, setMode] = useState<Mode>("place");
  const [rotationDeg, setRotationDeg] = useState(0); // 놓을 때 바라볼 방향 (0 = 정면)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<TreeConfig[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ text: string; login?: boolean } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [guest, setGuest] = useState<{ kakao: boolean } | null>(null); // 가입 전에 꾸미는 중
  const [joinOpen, setJoinOpen] = useState(false); // 가입 전: 저장 누르면 가입 창
  const [leaveTo, setLeaveTo] = useState<string | null>(null); // 가입 전: 저장 안 하고 나가려던 곳 ("back" = 뒤로 가기) → 한 번 더 물어봐요
  const dirty = useRef(false); // 가입 전에 꾸민 게 있는지 (기본 트리 그대로면 묻지 않아요)
  const okLeave = useRef(false); // 가입하러 가거나 '그냥 나갈래요'를 눌렀으면 더 묻지 않아요
  const [adopting, setAdopting] = useState(false); // 가입하고 돌아와서 꾸민 트리 저장 중
  // 저장 안 한 꾸미기는 이 브라우저에 남겨 둬요 → 뒤로 가거나 창을 닫아도 이어서 할 수 있어요
  const base = useRef(""); // 서버에 저장돼 있는 모습
  const [restored, setRestored] = useState(false);
  const draftKey = me ? `treeDraft:${me.username}` : "";

  useEffect(() => {
    (async () => {
      setLoadFailed(false);
      const m = await fetch("/api/me").then((r) => r.json());
      if (!m.user) {
        // 가입 전: 기본 트리로 시작하고, 꾸민 건 이 기기에 남겨 둬요
        const start = applyTreeSet(toAbsoluteDecorations(sanitizeTree(DEFAULT_TREE)), TREE_SETS[0]); // 이미 꾸며진 세트로 시작해요
        base.current = JSON.stringify(start);
        const g = readGuestTree();
        setRestored(!!g);
        setGuest({ kakao: !!m.kakao });
        setTree(g ?? start);
        track.act("guestedit");
        return;
      }
      setMe(m.user);
      const res = await fetch("/api/tree");
      if (res.status === 401) return router.replace("/login");
      const t = await res.json();
      // 예전 방식으로 저장된 소품 위치는 실제 자리로 바꿔서 시작 (저장하면 새 방식으로 저장돼요)
      const loaded = toAbsoluteDecorations(t.tree);
      const named = loaded.title === DEFAULT_TREE.title && !m.user.hasTree ? { ...loaded, title: `${m.user.nickname}의 트리` } : loaded;
      // 트리가 아직 없으면 이미 꾸며진 세트로 시작해요
      const start = !m.user.hasTree && named.decorations.length === 0 ? applyTreeSet(named, TREE_SETS[0]) : named;
      base.current = JSON.stringify(start);
      // 가입 전에 꾸민 트리가 있고 아직 내 트리가 없으면 → 그대로 저장하고 내 트리로 (이미 트리가 있으면 덮어쓰지 않아요)
      const g = readGuestTree();
      if (g && !m.user.hasTree) {
        const mine = { ...g, title: g.title === DEFAULT_TREE.title ? `${m.user.nickname}의 트리` : g.title };
        setTree(mine); setAdopting(true);
        const ok = await fetch("/api/tree", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(mine) }).then((r) => r.ok).catch(() => false);
        if (ok) {
          clearGuestTree();
          try { localStorage.removeItem(`treeDraft:${m.user.username}`); } catch { /* 괜찮아요 */ }
          track.act("guestdone");
          try { localStorage.setItem("malangJustBuilt", JSON.stringify(m.user.username)); } catch { /* 괜찮아요 */ } // 말랑이가 '트리 완성!'을 꼭 축하하게
          return router.replace(`/tree/${m.user.username}`);
        }
        // 저장이 안 되면 꾸미기 화면에 그대로 두고 다시 누르게 해요 (꾸민 건 내 임시 저장으로 옮겨요)
        try { localStorage.setItem(`treeDraft:${m.user.username}`, JSON.stringify({ base: base.current, tree: mine })); } catch { /* 괜찮아요 */ }
        clearGuestTree();
        setAdopting(false); setRestored(true);
        setSaveError({ text: "꾸민 트리를 저장하지 못했어요. 맨 아래 저장 버튼을 다시 눌러 주세요. 꾸민 건 그대로 있어요." });
        return;
      }
      if (g) clearGuestTree();
      const d = readTreeDraft(`treeDraft:${m.user.username}`, base.current);
      setRestored(!!d);
      setTree(d ?? start);
    })().catch(() => setLoadFailed(true));
  }, [router]);

  useEffect(() => {
    if (!tree || !guest) return;
    dirty.current = JSON.stringify(tree) !== base.current;
    if (!dirty.current) clearGuestTree(); else writeGuestTree(tree);
  }, [tree, guest]);

  // 가입 전에 꾸미다가 저장 안 하고 나가려 하면 한 번 더 물어봐요 (링크 누르기 · 뒤로 가기 · 창 닫기)
  useEffect(() => {
    if (!guest) return;
    const ask = (to: string) => { setJoinOpen(false); setLeaveTo(to); track.act("leaveshow"); };
    const onClick = (e: MouseEvent) => {
      if (okLeave.current || !dirty.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if (u.origin === location.origin && /^\/(signup|login|api\/auth\/kakao)/.test(u.pathname)) { okLeave.current = true; return; } // 가입·로그인하러 가는 길 (꾸민 건 그대로 저장돼요)
      if (u.origin === location.origin && u.pathname === "/edit") return;
      e.preventDefault(); e.stopPropagation(); // <Link> 가 먼저 움직이지 않게 (창 전체에서 먼저 잡아요)
      ask(u.origin === location.origin ? u.pathname + u.search + u.hash : u.href);
    };
    const onUnload = (e: BeforeUnloadEvent) => { if (okLeave.current || !dirty.current) return; e.preventDefault(); e.returnValue = ""; }; // 컴퓨터에서 창을 닫을 때 (휴대폰은 대부분 무시해요)
    // 뒤로 가기: 같은 주소를 한 칸 더 쌓아 두고, 뒤로 가면 물어본 뒤 다시 쌓아요
    window.history.pushState(window.history.state, "", location.href);
    const onPop = () => {
      if (okLeave.current || !dirty.current) { okLeave.current = true; window.history.back(); return; }
      window.history.pushState(window.history.state, "", location.href);
      ask("back");
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("popstate", onPop);
    return () => { window.removeEventListener("click", onClick, true); window.removeEventListener("beforeunload", onUnload); window.removeEventListener("popstate", onPop); };
  }, [guest]);

  const leaveAnyway = () => {
    const to = leaveTo; okLeave.current = true; setLeaveTo(null); track.act("leavego");
    if (to !== "back") { if (to && /^https?:/.test(to)) location.href = to; else router.push(to ?? "/"); return; }
    window.history.go(-2); // 쌓아 둔 한 칸 + 원래 뒤로 가기
    setTimeout(() => { if (location.pathname === "/edit") router.replace("/"); }, 500); // 링크로 바로 들어와 돌아갈 곳이 없으면 첫 화면으로
  };
  const daysLeft = Math.ceil((openDate().getTime() - Date.now()) / 864e5);

  useEffect(() => {
    if (!tree || !draftKey || adopting) return;
    try {
      if (JSON.stringify(tree) === base.current) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, JSON.stringify({ base: base.current, tree }));
    } catch { /* 저장이 막힌 브라우저 */ }
  }, [tree, draftKey, adopting]);

  // Q / E 키로 15°씩 돌리기 (놓을 소품, 또는 고른 소품)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select")) return;
      const k = e.key.toLowerCase();
      if (k !== "q" && k !== "e") return;
      const step = k === "q" ? -15 : 15;
      if (mode === "select" && selectedId) {
        setTree((t) => t && { ...t, decorations: t.decorations.map((d) => (d.id === selectedId ? { ...d, rotation: rad(wrapDeg(deg(d.rotation ?? 0) + step)) } : d)) });
      } else setRotationDeg((r) => wrapDeg(r + step));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, selectedId]);

  if (loadFailed)
    return (
      <main className="center" style={{ textAlign: "center" }}>
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 12 }}>트리를 불러오지 못했어요</h1>
          <button className="btn" onClick={() => location.reload()}>다시 불러오기</button>
        </div>
      </main>
    );
  if (adopting) return <main className="center">꾸민 트리를 저장하는 중... 🎄</main>;
  if (!tree || (!me && !guest)) return <main className="center">트리 불러오는 중... 🎄</main>;

  const update = (patch: Partial<TreeConfig>) => {
    setHistory((h) => [...h.slice(-30), tree]);
    setTree({ ...tree, ...patch });
  };
  const undo = () => {
    const prev = history[history.length - 1];
    if (prev) {
      setTree(prev);
      setHistory(history.slice(0, -1));
    }
  };
  const place = (d: Decoration) => update({ decorations: [...tree.decorations, d] });
  const remove = (id: string) => {
    if (id === selectedId) setSelectedId(null);
    update({ decorations: tree.decorations.filter((d) => d.id !== id) });
  };
  const selected = tree.decorations.find((d) => d.id === selectedId) ?? null;
  const patchSelected = (patch: Partial<Decoration>) =>
    selected && update({ decorations: tree.decorations.map((d) => (d.id === selected.id ? { ...d, ...patch } : d)) });
  const showStarToggle = canToggleStar(tree.treeModel);
  const isPastel = tree.treeModel === PASTEL_TREE_KEY;

  async function save() {
    if (guest) { track.act("guestsave"); writeGuestTree(tree!); return setJoinOpen(true); } // 가입 전: 꾸민 건 이 기기에 두고 가입하러
    setSaving(true); setSaveError(null);
    const res = await fetch("/api/tree", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(tree) }).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      try { localStorage.removeItem(draftKey); } catch { /* 괜찮아요 */ }
      return router.push(`/tree/${me!.username}`);
    }
    if (res?.status === 401) return setSaveError({ text: "로그인이 풀렸어요. 다시 로그인하고 꾸미기로 오면 지금 모습 그대로 이어져요.", login: true });
    setSaveError({ text: "저장하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요. 꾸민 건 그대로 있어요." });
  }

  const tool: Tool =
    mode === "erase" ? "erase" : mode === "select" ? "select" : { type: assetType, color: assetColor, scale: assetScale, rotation: rad(rotationDeg) };
  const toolBtn = (m: Mode, label: string) => (
    <button
      className={`btn small ${mode === m ? "" : "ghost"}`}
      style={mode === m ? {} : { color: "var(--ink)", background: "#f3e9da" }}
      onClick={() => { setMode(m); if (m !== "select") setSelectedId(null); }}
    >
      {label}
    </button>
  );

  return (
    <main className="editor">
      <div className="canvas-wrap">
        <TreeScene
          tree={tree} mode="edit" tool={tool} onPlace={place} onRemove={remove}
          selectedId={selectedId} onSelect={setSelectedId}
          onMoveSelected={(position) => patchSelected({ position, abs: true })}
        />
        <div className="float-hint">
          {mode === "erase"
            ? "🧽 지울 소품을 눌러요"
            : mode === "select"
              ? selected ? "✋ 바닥을 누르면 그 자리로 옮겨요" : "✋ 바꾸고 싶은 소품을 눌러요"
              : `👆 바닥을 눌러 '${ASSETS[assetType]?.label}' 놓기`}
          {(mode === "place" || (mode === "select" && selected)) && <span className="only-mouse"> · Q/E 로 돌리기</span>}
        </div>
      </div>

      <aside className="panel">
        <h2>{!me ? "🎄 내 트리 꾸미기" : me.hasTree ? "🎨 트리 다시 꾸미기" : `🎉 ${me.nickname}, 환영해요!`}</h2>
        {me && !me.hasTree && <QuestSteps done={1} />}
        <p className="sub">{!me ? "가입 없이 먼저 꾸며 보세요! 다 꾸미고 저장할 때 가입하면 내 트리 링크가 생겨요." : me.hasTree ? "바꾸고 싶은 곳을 고쳐보세요." : "마음대로 꾸미고 맨 아래에서 저장하면 미션 완료!"}</p>

        {restored && (
          <p className="draft-note">
            저장 안 한 꾸미기를 불러왔어요
            <button type="button" className="linkish" onClick={() => { setTree(JSON.parse(base.current)); setHistory([]); setSelectedId(null); setRestored(false); }}>버리기</button>
          </p>
        )}

        {(!me || !me.hasTree) && (
          <section className="set-pick">
            <h3>✨ 세트 고르기</h3>
            <p className="note">이미 꾸며진 세트예요. 마음에 드는 걸 고르고 <b>트리 색만 바꿔도</b> 충분해요!</p>
            <div className="set-grid">
              {TREE_SETS.map((s) => (
                <button key={s.id} type="button" className={matchTreeSet(tree) === s.id ? "on" : ""}
                  onClick={() => { track.act("treeset"); setSelectedId(null); update(applyTreeSet(tree, s)); }}>
                  <span aria-hidden>{s.emoji}</span>{s.name}
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <label className="field">
            <span>트리 이름</span>
            <input className="input" value={tree.title} maxLength={30} onChange={(e) => setTree({ ...tree, title: e.target.value })} />
          </label>
          {!isPastel && <div className="tool-row">
            {PRESETS.map((p) => (
              <button key={p.name} className="btn ghost small" style={{ color: "var(--ink)", background: "#f3e9da" }} onClick={() => update(p.patch)}>
                {p.name}
              </button>
            ))}
          </div>}
        </section>

        {HAS_KAYKIT && (
          <section>
            <h3>🌲 트리 고르기</h3>
            <div className="palette">
              {TREE_MODELS.map((m) => (
                <button key={m.key} className={tree.treeModel === m.key ? "on" : ""} onClick={() => update({ treeModel: m.key, showStar: true })}>
                  <ModelThumb file={m.file} alt={m.name} />
                  {m.name}
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <h3>🎨 트리 모양</h3>
          {isPastel ? (
            <>
              {(["gradient", "mix"] as const).map((group) => (
                <div key={group} className="pal-group">
                  <span className="pal-label">{group === "gradient" ? "그라데이션 (한 색)" : "믹스 (여러 색)"}</span>
                  <div className="pal-grid">
                    {Object.entries(PASTEL_PALETTES).filter(([, p]) => p.group === group).map(([key, p]) => (
                      <button
                        key={key}
                        className={`pal ${resolvePalette(tree.pastelPalette) === key ? "on" : ""}`}
                        onClick={() => update({ pastelPalette: key })}
                        title={p.name}
                      >
                        <span className="pal-tree">{[...p.layers].reverse().map((c, i) => <i key={i} style={{ background: c, width: 14 + i * 7 }} />)}</span>
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="row">트리 색 (흰색 = 원래 색) <input type="color" value={tree.treeColor} onChange={(e) => update({ treeColor: e.target.value })} /></div>
          )}
          {!HAS_KAYKIT && <div className="row">기둥 색 <input type="color" value={tree.trunkColor} onChange={(e) => update({ trunkColor: e.target.value })} /></div>}
          <div className="row">키 <input type="range" min={0.7} max={1.4} step={0.05} value={tree.treeHeight} onChange={(e) => update({ treeHeight: +e.target.value })} /></div>
          <div className="row">통통함 <input type="range" min={0.7} max={1.4} step={0.05} value={tree.treeWidth} onChange={(e) => update({ treeWidth: +e.target.value })} /></div>
        </section>

        <section>
          <h3>🌙 배경</h3>
          <div className="theme-grid">
            {ROOM_THEMES.map((t) => (
              <button
                key={t.id}
                className={`theme ${tree.roomTheme === t.id ? "on" : ""}`}
                onClick={() => update({ roomTheme: t.id, bgColor: t.wall })}
              >
                <span
                  className="theme-swatch"
                  style={{
                    background: t.kind === "outdoor"
                      ? `radial-gradient(ellipse 70% 30% at 50% 100%, ${t.snow} 60%, transparent 62%), linear-gradient(180deg, ${t.sky[0]}, ${t.sky[1]} 60%, ${t.sky[2]})`
                      : `linear-gradient(180deg, ${t.wall} 0 70%, ${t.floor} 70%)`,
                  }}
                >
                  {t.kind === "room" && <i style={{ background: `linear-gradient(${t.sky[0]}, ${t.sky[2]})` }} />}
                </span>
                {t.emoji} {t.name}
              </button>
            ))}
          </div>
          {getTheme(tree.roomTheme).kind === "room" && (
            <div className="row">벽지 색 바꾸기 <input type="color" value={tree.bgColor} onChange={(e) => update({ bgColor: e.target.value })} /></div>
          )}
        </section>

        <section>
          <h3>✨ 효과</h3>
          {showStarToggle && (
            <div className="row">
              <label><input className="switch" type="checkbox" checked={tree.showStar} onChange={(e) => update({ showStar: e.target.checked })} /> 꼭대기 별</label>
              {!usesOwnStar(tree.treeModel) && <input type="color" value={tree.starColor} onChange={(e) => update({ starColor: e.target.value })} />}
            </div>
          )}
          <div className="row"><label><input className="switch" type="checkbox" checked={tree.lights} onChange={(e) => update({ lights: e.target.checked })} /> 반짝이 전구</label></div>
          {tree.lights && (
            <div className="light-opts">
              <Seg label="불빛 세기" value={tree.glow} options={[[0.5, "은은하게"], [1, "보통"], [1.6, "반짝반짝"]]} onPick={(glow) => update({ glow })} />
              {isPastel && <Seg label="전구 색" value={tree.bulbs} options={[["warm", "노란빛"], ["candy", "알록달록"]]} onPick={(bulbs) => update({ bulbs })} />}
            </div>
          )}
          {isPastel && (
            <div className="row"><label><input className="switch" type="checkbox" checked={tree.pastelBase} onChange={(e) => update({ pastelBase: e.target.checked })} /> 눈 구름 받침 <span className="note" style={{ margin: 0 }}>(끄면 나무 밑동이 보여요)</span></label></div>
          )}
          <div className="row"><label><input className="switch" type="checkbox" checked={tree.snow} onChange={(e) => update({ snow: e.target.checked })} /> 눈 내리기</label></div>
        </section>


        <section>
          <h3>🎁 방 꾸미기 ({tree.decorations.length}개)</h3>
          <p className="note">💌 나무에 다는 장식은 <b>친구들이 편지로</b> 달아줘요! 나는 트리 밑과 방을 꾸며요.</p>
          <div className="tool-row" style={{ marginTop: 0, marginBottom: 10 }}>
            {toolBtn("place", "🎁 놓기")}
            {toolBtn("select", "✋ 고르기")}
            {toolBtn("erase", "🧽 지우개")}
          </div>

          {mode === "select" && (
            <div className="selected-card">
              {selected ? (
                <>
                  <b>고른 소품: {ASSETS[selected.type]?.label ?? selected.type}</b>
                  <div className="row">방향 {deg(selected.rotation ?? 0)}°
                    <input type="range" min={-180} max={180} step={5} value={deg(selected.rotation ?? 0)} onChange={(e) => patchSelected({ rotation: rad(+e.target.value) })} />
                  </div>
                  <div className="row">크기
                    <input type="range" min={0.3} max={3} step={0.1} value={selected.scale} onChange={(e) => patchSelected({ scale: +e.target.value })} />
                  </div>
                  <div className="tool-row">
                    <button className="btn small ghost" style={{ color: "var(--ink)", background: "#f3e9da" }} onClick={() => remove(selected.id)}>🗑️ 이 소품 지우기</button>
                    <button className="btn small ghost" style={{ color: "var(--ink)", background: "#f3e9da" }} onClick={() => setSelectedId(null)}>고르기 끝</button>
                  </div>
                  <p className="note" style={{ margin: 0 }}>바닥을 누르면 그 자리로 옮겨요.</p>
                </>
              ) : (
                <p className="note" style={{ margin: 0 }}>화면에서 바꾸고 싶은 소품을 눌러요. 방향·크기를 바꾸거나 옮길 수 있어요.</p>
              )}
            </div>
          )}

          <div className="tabs">
            {TABS.filter((t) => ownerCats.includes(t.id) && Object.values(ASSETS).some((a) => a.category === t.id)).map((t) => (
              <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </div>
          <div className="palette scroll">
            {Object.entries(ASSETS)
              .filter(([, a]) => a.category === tab)
              .map(([key, a]) => (
                <button
                  key={key}
                  title={a.label}
                  className={mode === "place" && assetType === key ? "on" : ""}
                  onClick={() => {
                    setMode("place");
                    setSelectedId(null);
                    setAssetType(key);
                    setAssetColor(a.defaultColor);
                  }}
                >
                  {a.file ? <ModelThumb file={a.file} alt={a.label} /> : <span className="e">{a.emoji}</span>}
                  {a.label}
                </button>
              ))}
          </div>
          <div className="row">색 입히기 (흰색 = 원래 색) <input type="color" value={assetColor} onChange={(e) => setAssetColor(e.target.value)} /></div>
          <div className="row">크기 <input type="range" min={0.3} max={3} step={0.1} value={assetScale} onChange={(e) => setAssetScale(+e.target.value)} /></div>
          <div className="row">방향 {rotationDeg}° <span className="note only-mouse" style={{ margin: 0 }}>(Q/E)</span>
            <input type="range" min={-180} max={180} step={5} value={rotationDeg} onChange={(e) => setRotationDeg(+e.target.value)} />
          </div>
          <div className="tool-row">
            <button className="btn small ghost" style={{ color: "var(--ink)", background: "#f3e9da" }} onClick={undo} disabled={!history.length}>↩️ 되돌리기</button>
            <button className="btn small ghost" style={{ color: "var(--ink)", background: "#f3e9da" }} onClick={() => confirm("장식을 모두 지울까요?") && update({ decorations: [] })}>🗑️ 모두 지우기</button>
          </div>
        </section>

        <section>
          <h3>🔒 설정</h3>
          <div className="row"><label><input className="switch" type="checkbox" checked={tree.hideCount} onChange={(e) => update({ hideCount: e.target.checked })} /> 다른 사람에게 편지 개수와 쓴 사람 숨기기</label></div>
        </section>

        <div className="save-bar">
          {saveError && <p className="error" role="alert">{saveError.text}{saveError.login && <> <Link href="/login">로그인하기</Link></>}</p>}
          <button className="btn green block" onClick={save} disabled={saving}>{saving ? "저장 중..." : guest ? "💾 저장하고 내 트리 만들기" : "💾 저장하고 내 트리 보기"}</button>
        </div>
      </aside>
      {(joinOpen || leaveTo !== null) && guest && (
        <div className="modal-bg" onClick={() => { setJoinOpen(false); setLeaveTo(null); }}>
          <div className="modal join-sheet" role="dialog" aria-modal="true" aria-labelledby="join-title" onClick={(e) => e.stopPropagation()}>
            <button className="close" aria-label="닫기" onClick={() => { setJoinOpen(false); setLeaveTo(null); }}>×</button>
            <h2 id="join-title">{leaveTo !== null ? "잠깐만요! 아직 저장 안 됐어요 🎄" : "거의 다 됐어요! 🎄"}</h2>
            <p className="sub">{leaveTo !== null
              ? `지금 나가면 친구들이 편지를 달아 줄 내 트리 링크가 안 생겨요. 가입만 하면 꾸민 그대로 저장돼요.${daysLeft > 0 ? ` 크리스마스 D-${daysLeft}!` : ""}`
              : "가입만 하면 꾸민 트리가 그대로 저장되고, 친구들에게 보낼 내 트리 링크가 생겨요."}</p>
            {guest.kakao && <KakaoButton label="카카오로 3초 만에 저장하기" />}
            <Link className={`btn block ${guest.kakao ? "ghost join-alt" : ""}`} href="/signup">{guest.kakao ? "아이디로 가입하기" : "가입하고 저장하기"}</Link>
            <p className="foot">이미 계정이 있나요? <Link href="/login">로그인</Link></p>
            {leaveTo !== null && <button type="button" className="btn ghost block leave-anyway" onClick={leaveAnyway}>그냥 나갈래요</button>}
            <p className="note">꾸민 건 이 기기에 남아 있어요. 다른 데 다녀와도 그대로예요.</p>
          </div>
        </div>
      )}
    </main>
  );
}

/** 나란히 있는 버튼 중 하나 고르기 */
function Seg<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="seg-row">
      <span>{label}</span>
      <div className="seg" role="group" aria-label={label}>
        {options.map(([v, name]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{name}</button>)}
      </div>
    </div>
  );
}
