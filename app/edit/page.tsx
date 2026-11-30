"use client";
// 트리 꾸미기 화면 — 회원가입 후 첫 로그인 때 여기로 와요
import { useRouter } from "next/navigation";
import { MALANG_ACCS, MALANG_FRIENDS, malangArt } from "@/lib/malang";
import { malangSound } from "@/lib/malangSound";
import { useEffect, useState } from "react";
import TreeScene, { type Tool } from "@/components/TreeScene";
import ModelThumb from "@/components/ModelThumb";
import { ASSETS, HAS_KAYKIT, PASTEL_TREE_KEY, TREE_MODELS, canToggleStar, usesOwnStar, type Category } from "@/lib/assets";
import { PASTEL_PALETTES, resolvePalette } from "@/lib/pastelTree";
import { ROOM_THEMES, getTheme } from "@/lib/themes";
import { DEFAULT_TREE, toAbsoluteDecorations, type Decoration, type TreeConfig } from "@/lib/types";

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

  useEffect(() => {
    (async () => {
      const m = await fetch("/api/me").then((r) => r.json());
      if (!m.user) return router.replace("/login");
      setMe(m.user);
      const t = await fetch("/api/tree").then((r) => r.json());
      // 예전 방식으로 저장된 소품 위치는 실제 자리로 바꿔서 시작 (저장하면 새 방식으로 저장돼요)
      const loaded = toAbsoluteDecorations(t.tree);
      setTree(loaded.title === DEFAULT_TREE.title && !m.user.hasTree ? { ...loaded, title: `${m.user.nickname}의 트리` } : loaded);
    })();
  }, [router]);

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

  if (!tree || !me) return <main className="center">트리 불러오는 중... 🎄</main>;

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
    setSaving(true);
    const res = await fetch("/api/tree", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(tree) });
    setSaving(false);
    if (res.ok) router.push(`/tree/${me!.username}`);
    else alert("저장에 실패했어요. 다시 시도해주세요.");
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
              ? selected ? "✋ 바닥을 누르면 그 자리로 옮겨요 · Q/E 로 돌리기" : "✋ 바꾸고 싶은 소품을 눌러요"
              : `👆 바닥을 눌러 '${ASSETS[assetType]?.label}' 놓기 · Q/E 로 방향 돌리기`}
        </div>
      </div>

      <aside className="panel">
        <h2>{me.hasTree ? "🎨 트리 다시 꾸미기" : `🎉 ${me.nickname}, 환영해요!`}</h2>
        <p className="sub">{me.hasTree ? "바꾸고 싶은 곳을 고쳐보세요." : "① 트리 고르기 → ② 색·모양 바꾸기 → ③ 트리 밑과 방 꾸미기 → 저장!"}</p>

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
          {isPastel && (
            <div className="row"><label><input className="switch" type="checkbox" checked={tree.pastelBase} onChange={(e) => update({ pastelBase: e.target.checked })} /> 눈 구름 받침 <span className="note" style={{ margin: 0 }}>(끄면 나무 밑동이 보여요)</span></label></div>
          )}
          <div className="row"><label><input className="switch" type="checkbox" checked={tree.snow} onChange={(e) => update({ snow: e.target.checked })} /> 눈 내리기</label></div>
        </section>

        <section>
          <h3>🧸 말랑 친구</h3>
          <div className="row"><label><input className="switch" type="checkbox" checked={tree.mascot} onChange={(e) => update({ mascot: e.target.checked })} /> 화면 구석에 보이기 <span className="note" style={{ margin: 0 }}>(인사하고 안내해요, 꾹 누르면 말랑!)</span></label></div>
          {tree.mascot && (
            <>
              <div className="malang-grid" role="radiogroup" aria-label="말랑 친구 고르기">
                {MALANG_FRIENDS.map((f) => (
                  <button key={f.id} type="button" role="radio" aria-checked={tree.mascotFriend === f.id}
                    className={`malang-pick ${tree.mascotFriend === f.id ? "on" : ""}`} onClick={() => { update({ mascotFriend: f.id }); malangSound.ui(); }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={malangArt(f.id, tree.mascotAcc)} alt="" />
                    <span>{f.name}</span>
                  </button>
                ))}
              </div>
              <div className="malang-accs" role="radiogroup" aria-label="꾸미기">
                {MALANG_ACCS.map((a) => (
                  <button key={a.id} type="button" role="radio" aria-checked={tree.mascotAcc === a.id}
                    className={`chip ${tree.mascotAcc === a.id ? "on" : ""}`} onClick={() => { update({ mascotAcc: a.id }); malangSound.ui(); }}>
                    {a.name}
                  </button>
                ))}
              </div>
            </>
          )}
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
          <div className="row">방향 {rotationDeg}° <span className="note" style={{ margin: 0 }}>(Q/E)</span>
            <input type="range" min={-180} max={180} step={5} value={rotationDeg} onChange={(e) => setRotationDeg(+e.target.value)} />
          </div>
          <div className="tool-row">
            <button className="btn small ghost" style={{ color: "var(--ink)", background: "#f3e9da" }} onClick={undo} disabled={!history.length}>↩️ 되돌리기</button>
            <button className="btn small ghost" style={{ color: "var(--ink)", background: "#f3e9da" }} onClick={() => confirm("장식을 모두 지울까요?") && update({ decorations: [] })}>🗑️ 모두 지우기</button>
          </div>
        </section>

        <section>
          <h3>🔒 설정</h3>
          <div className="row"><label><input className="switch" type="checkbox" checked={tree.hideCount} onChange={(e) => update({ hideCount: e.target.checked })} /> 다른 사람에게 편지 개수 숨기기</label></div>
        </section>

        <div className="save-bar">
          <button className="btn green block" onClick={save} disabled={saving}>{saving ? "저장 중..." : "💾 저장하고 내 트리 보기"}</button>
        </div>
      </aside>
    </main>
  );
}
