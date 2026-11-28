// public/models 안의 .gltf / .glb 파일을 찾아서 lib/asset-manifest.json 을 만들어요.
// npm run dev / build 할 때 자동으로 실행됩니다.
//
// category
//   tree     : 기본 트리로 고를 수 있는 모델
//   ornament : 트리에 다는 장식 (트리 크기에 맞게 작게)
//   floor    : 트리 밑/바닥에 두는 것 (원래 크기)
//   room     : 방 꾸미기 가구 (원래 크기)
// 새 모델을 넣었는데 분류가 이상하면 아래 RULES 를 고치면 돼요.
import { promises as fs } from "fs";
import path from "path";

const root = path.join(process.cwd(), "public", "models");
const out = path.join(process.cwd(), "lib", "asset-manifest.json");

const COLORS = { blue: "파랑", green: "초록", red: "빨강", white: "흰색", yellow: "노랑", brown: "갈색" };

// [정규식, 분류, 한글 이름] — 위에서부터 먼저 맞는 규칙을 씀
const RULES = [
  [/^christmas_tree_decorated$/, "tree", "장식된 트리"],
  [/^christmas_tree_withoutlights$/, "tree", "전구 없는 트리"],
  [/^christmas_tree$/, "tree", "크리스마스 트리"],
  [/^christmas_tree_base$/, "room", "트리 받침"],
  [/^bell_decorated$/, "ornament", "리본 종"],
  [/^bell$/, "ornament", "종"],
  [/^candycane/, "ornament", "지팡이 사탕"],
  [/^cookie$/, "ornament", "쿠키"],
  [/^gingerbread_man$/, "ornament", "진저브레드맨"],
  [/^mistletoe_(\w)$/, "ornament", "겨우살이 $1"],
  [/^wreath$/, "ornament", "리스"],
  [/^lantern_mini$/, "ornament", "미니 랜턴"],
  [/^present_sphere_(\w)_(\w+)$/, "ornament", "동그란 선물 $1 ($2)"],
  [/^snowball$/, "ornament", "눈뭉치"],
  [/^present_(\w)_(\w+)$/, "floor", "선물상자 $1 ($2)"],
  [/^snowman_(\w)$/, "floor", "눈사람 $1"],
  [/^gingerbread_house_decorated$/, "floor", "장식된 과자집"],
  [/^gingerbread_house$/, "floor", "과자집"],
  [/^lantern_decorated$/, "floor", "장식된 가로등"],
  [/^lantern$/, "floor", "가로등"],
  [/^snowball_pile$/, "floor", "눈뭉치 더미"],
  [/^snowball_cannon$/, "floor", "눈뭉치 대포"],
  [/^train_locomotive$/, "floor", "기차 머리"],
  [/^train_tender_presents_(\w)$/, "floor", "선물 실은 기차칸 $1"],
  [/^train_tender_coal$/, "floor", "석탄 기차칸"],
  [/^train_tender_empty$/, "floor", "빈 기차칸"],
  [/^train_wagon$/, "floor", "기차 화물칸"],
  [/^basketball$/, "floor", "농구공"],
  [/^football$/, "floor", "축구공"],
  [/^hot_chocolate_decorated$/, "floor", "장식된 핫초코"],
  [/^hot_chocolate$/, "floor", "핫초코"],
  [/^milk$/, "floor", "우유"],
  [/^plate_decorated_(\w)$/, "floor", "간식 접시 $1"],
  [/^plate_small_(\w+)$/, "room", "작은 접시 ($1)"],
  [/^plate_(\w+)$/, "room", "접시 ($1)"],
  [/^chair_large_(\w+)$/, "room", "안락의자 ($1)"],
  [/^footstool_(\w+)$/, "room", "발받침 ($1)"],
  [/^stool$/, "room", "나무 의자"],
  [/^carpet_round_large$/, "room", "큰 러그"],
  [/^carpet_round_small$/, "room", "작은 러그"],
  [/^tracks_(.+)$/, "room", "기찻길 ($1)"],
];

function classify(key) {
  for (const [re, category, label] of RULES) {
    const m = key.match(re);
    if (m) {
      const name = label.replace(/\$(\d)/g, (_, i) => COLORS[m[i]] ?? m[i].replace(/_/g, " ").toUpperCase());
      return { category, name };
    }
  }
  // 규칙에 없는 새 모델: 이름에 tree 있으면 트리, 아니면 바닥 장식
  return { category: /tree/.test(key) ? "tree" : "floor", name: key.replace(/_/g, " ") };
}

async function walk(dir) {
  let entries = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return []; }
  const files = await Promise.all(entries.map((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(gltf|glb)$/i.test(e.name) ? [p] : [];
  }));
  return files.flat();
}

const files = (await walk(root)).sort();
const seen = new Set();
const models = [];
for (const f of files) {
  const base = path.basename(f).replace(/\.(gltf|glb)$/i, "");
  const key = base.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  if (seen.has(key)) continue; // 같은 모델이 gltf/glb 둘 다 있으면 하나만
  seen.add(key);
  models.push({
    key,
    ...classify(key),
    file: "/models/" + path.relative(root, f).split(path.sep).map(encodeURIComponent).join("/"),
  });
}
const order = { tree: 0, ornament: 1, floor: 2, room: 3 };
models.sort((a, b) => order[a.category] - order[b.category]);
await fs.writeFile(out, JSON.stringify(models, null, 2) + "\n");
const count = (c) => models.filter((m) => m.category === c).length;
console.log(`[assets] ${models.length}개 3D 모델 (트리 ${count("tree")}, 장식 ${count("ornament")}, 바닥 ${count("floor")}, 방 ${count("room")}) → lib/asset-manifest.json`);
