"use client";
// 트리 꾸미기 화면 — 회원가입 후 첫 로그인 때 여기로 와요
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import TreeScene, { type Tool } from "@/components/TreeScene";
import ModelThumb from "@/components/ModelThumb";
import { ASSETS, HAS_KAYKIT, PLAIN_TREE_KEY, TREE_MODELS, type Category } from "@/lib/assets";
import { DEFAULT_TREE, type Decoration, type TreeConfig } from "@/lib/types";

// 트리 색은 KayKit 원래 색에 곱해져요 (흰색 = 원래 색)
const PRESETS: { name: string; patch: Partial<TreeConfig> }[] = [
  { name: "🌲 원래 색", patch: { treeColor: "#ffffff", bgColor: "#2a1f2e" } },
  { name: "🌸 핑크", patch: { treeColor: "#ffb0d0", bgColor: "#3b2440" } },
  { name: "❄️ 겨울왕국", patch: { treeColor: "#bfe6ff", bgColor: "#1b2a4a" } },
  { name: "✨ 골드", patch: { treeColor: "#ffd98a", bgColor: "#2b1d14" } },
];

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
  const [erasing, setErasing] = useState(false);
  const [history, setHistory] = useState<TreeConfig[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const m = await fetch("/api/me").then((r) => r.json());
      if (!m.user) return router.replace("/login");
      setMe(m.user);
      const t = await fetch("/api/tree").then((r) => r.json());
      setTree(t.tree.title === DEFAULT_TREE.title && !m.user.hasTree ? { ...t.tree, title: `${m.user.nickname}의 트리` } : t.tree);
    })();
  }, [router]);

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
  const remove = (id: string) => update({ decorations: tree.decorations.filter((d) => d.id !== id) });

  async function save() {
    setSaving(true);
    const res = await fetch("/api/tree", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(tree) });
    setSaving(false);
    if (res.ok) router.push(`/tree/${me!.username}`);
    else alert("저장에 실패했어요. 다시 시도해주세요.");
  }

  const tool: Tool = erasing ? "erase" : { type: assetType, color: assetColor, scale: assetScale };

  return (
    <main className="editor">
      <div className="canvas-wrap">
        <TreeScene tree={tree} mode="edit" tool={tool} onPlace={place} onRemove={remove} />
        <div className="float-hint">
          {erasing
            ? "🧽 지울 장식을 눌러요"
            : ASSETS[assetType]?.category === "ornament"
              ? `👆 트리를 눌러 '${ASSETS[assetType].label}' 달기 · 드래그로 돌려보기`
              : `👆 바닥을 눌러 '${ASSETS[assetType]?.label}' 놓기 · 드래그로 돌려보기`}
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
          <div className="tool-row">
            {PRESETS.map((p) => (
              <button key={p.name} className="btn ghost small" style={{ color: "var(--ink)", background: "#f3e9da" }} onClick={() => update(p.patch)}>
                {p.name}
              </button>
            ))}
          </div>
        </section>

        {HAS_KAYKIT && (
          <section>
            <h3>🌲 트리 고르기</h3>
            <div className="palette">
              {TREE_MODELS.map((m) => (
                <button key={m.key} className={tree.treeModel === m.key ? "on" : ""} onClick={() => update({ treeModel: m.key, showStar: m.key === PLAIN_TREE_KEY })}>
                  <ModelThumb file={m.file} alt={m.name} />
                  {m.name}
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <h3>🎨 트리 모양</h3>
          <div className="row">트리 색 (흰색 = 원래 색) <input type="color" value={tree.treeColor} onChange={(e) => update({ treeColor: e.target.value })} /></div>
          {!HAS_KAYKIT && <div className="row">기둥 색 <input type="color" value={tree.trunkColor} onChange={(e) => update({ trunkColor: e.target.value })} /></div>}
          <div className="row">키 <input type="range" min={0.7} max={1.4} step={0.05} value={tree.treeHeight} onChange={(e) => update({ treeHeight: +e.target.value })} /></div>
          <div className="row">통통함 <input type="range" min={0.7} max={1.4} step={0.05} value={tree.treeWidth} onChange={(e) => update({ treeWidth: +e.target.value })} /></div>
          <div className="row">방 벽지 색 <input type="color" value={tree.bgColor} onChange={(e) => update({ bgColor: e.target.value })} /></div>
        </section>

        <section>
          <h3>✨ 효과</h3>
          <div className="row">
            <label><input className="switch" type="checkbox" checked={tree.showStar} onChange={(e) => update({ showStar: e.target.checked })} /> 꼭대기 별</label>
            <input type="color" value={tree.starColor} onChange={(e) => update({ starColor: e.target.value })} />
          </div>
          <div className="row"><label><input className="switch" type="checkbox" checked={tree.lights} onChange={(e) => update({ lights: e.target.checked })} /> 반짝이 전구</label></div>
          <div className="row"><label><input className="switch" type="checkbox" checked={tree.snow} onChange={(e) => update({ snow: e.target.checked })} /> 눈 내리기</label></div>
        </section>

        <section>
          <h3>🎁 방 꾸미기 ({tree.decorations.length}개)</h3>
          <p className="note">💌 나무에 다는 장식은 <b>친구들이 편지로</b> 달아줘요! 나는 트리 밑과 방을 꾸며요.</p>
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
                  className={!erasing && assetType === key ? "on" : ""}
                  onClick={() => {
                    setErasing(false);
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
          <div className="tool-row">
            <button className={`btn small ${erasing ? "" : "ghost"}`} style={erasing ? {} : { color: "var(--ink)", background: "#f3e9da" }} onClick={() => setErasing(!erasing)}>🧽 지우개</button>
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
