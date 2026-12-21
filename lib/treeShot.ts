"use client";
// 📸 인스타 스토리 그림(1080×1920) 만들기 — mood: 준비된 그림(public/share/story.jpg)에 이름 넣기 / tree: 지금 보이는 3D 트리 사진
// TreeScene 이 사진 찍는 함수를 맡겨 두면(setTreeCamera), 공유창이 가져다 써요
type Snap = (w: number, h: number, wide?: boolean) => HTMLCanvasElement;
let snap: Snap | null = null;
export const setTreeCamera = (f: Snap | null) => { snap = f; };
/** 공유창 위에 보여 줄 가로 사진 (트리가 오른쪽에 와요). 아직 트리가 없으면 "" */
export const treePhoto = () => { try { return snap?.(840, 440, true).toDataURL("image/jpeg", 0.88) ?? ""; } catch { return ""; } };

export type StoryStyle = "mood" | "tree";
type Who = { nickname: string; username: string; host: string };
const W = 1080, H = 1920;
// 인스타가 위 250px·아래 340px 을 버튼으로 가려서, 글은 그 안쪽에만 넣어요

export async function makeStory(style: StoryStyle, p: Who): Promise<File | null> {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  if (!g) return null;
  g.textAlign = "center"; g.textBaseline = "middle";
  if (!(await (style === "mood" ? drawMood : drawTree)(g, p))) return null;
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.92));
  return blob && new File([blob], style === "mood" ? "merry-treesmas.jpg" : "my-tree.jpg", { type: "image/jpeg" });
}

const family = (v: string) => getComputedStyle(document.body).getPropertyValue(v).trim() || "sans-serif";
/** 가운데 글 한 줄. 이름이 길면 max 에 맞게 줄여요 */
function text(g: CanvasRenderingContext2D, s: string, y: number, size: number, font: string, color: string, max: number, weight = 400) {
  g.fillStyle = color;
  do g.font = `${weight} ${size}px ${font}`; while (g.measureText(s).width > max && (size -= 2) > 20);
  g.fillText(s, W / 2, y);
}

async function drawMood(g: CanvasRenderingContext2D, p: Who) {
  const font = family("--font-story"), name = `${p.nickname}의 트리에 편지를 달아 주세요`;
  const img = new Image();
  img.src = "/share/story.jpg";
  await Promise.all([img.decode(), document.fonts.load(`400 70px ${font}`, `올해가 가기 전에 고맙다는 말, 한 통 메리 트리스마스${p.host}`).catch(() => {}), document.fonts.load(`700 44px ${font}`, name).catch(() => {})]);
  g.drawImage(img, 0, 0, W, H);
  g.shadowColor = "rgba(11,21,58,.8)"; g.shadowBlur = 22; g.shadowOffsetY = 2;
  text(g, "올해가 가기 전에", 311, 70, font, "#fdf6e9", 900);
  text(g, "고맙다는 말, 한 통", 409, 70, font, "#fdf6e9", 900);
  g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0;
  text(g, name, 1488, 46, font, "#6d4a4c", 880, 700);
  text(g, `메리 트리스마스 · ${p.host}`, 1546, 28, font, "#6d4a4c", 880);
  return true;
}

async function drawTree(g: CanvasRenderingContext2D, p: Who) {
  const title = family("--font-title"), body = family("--font-body");
  await Promise.all([document.fonts.load(`64px ${title}`, p.nickname + "의 트리에 편지를 달아 주세요"), document.fonts.load(`36px ${body}`, "가입 없이 쓸 수 있고, 크리스마스에 열려요 아이디")]).catch(() => {});
  if (!snap) return false;
  g.drawImage(snap(W, H), 0, 0, W, H);
  const card = (y: number, h: number, w: number) => { g.fillStyle = "rgba(255,255,255,.94)"; g.beginPath(); g.roundRect((W - w) / 2, y, w, h, 44); g.fill(); };
  card(270, 220, 860);
  text(g, `${p.nickname}의 트리에`, 340, 60, title, "#3a2f52", 780);
  text(g, "편지를 달아 주세요 💌", 424, 68, title, "#c8322f", 780);
  card(1435, 140, 860);
  text(g, "가입 없이 쓸 수 있고, 크리스마스에 열려요", 1480, 36, body, "#3a2f52", 790);
  text(g, `${p.host} · 아이디 ${p.username}`, 1532, 32, body, "#6f6475", 790);
  return true;
}
