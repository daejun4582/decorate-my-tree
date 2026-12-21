// 저장소: Vercel Blob에 JSON 파일로 저장합니다.
// BLOB_READ_WRITE_TOKEN이 없으면(로컬 개발) 프로젝트의 .data/ 폴더에 저장합니다.
import { put, get, list, del } from "@vercel/blob";
import { promises as fs } from "fs";
import path from "path";

const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
const access = (process.env.BLOB_ACCESS === "public" ? "public" : "private") as
  | "public"
  | "private";
const LOCAL_DIR = path.join(process.cwd(), ".data");

export async function readJSON<T>(pathname: string): Promise<T | null> {
  if (!useBlob) {
    try {
      return JSON.parse(await fs.readFile(path.join(LOCAL_DIR, pathname), "utf8"));
    } catch {
      return null;
    }
  }
  try {
    const res = await get(pathname, { access, useCache: false });
    if (!res || !res.stream) return null;
    return (await new Response(res.stream).json()) as T;
  } catch (e: unknown) {
    if (e instanceof Error && /not.?found/i.test(e.name + e.message)) return null;
    throw e;
  }
}

export async function writeJSON(pathname: string, data: unknown): Promise<void> {
  const body = JSON.stringify(data);
  if (!useBlob) {
    const file = path.join(LOCAL_DIR, pathname);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
    return;
  }
  await put(pathname, body, {
    access,
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
  });
}

/** 파일 하나 지우기 (없으면 그냥 넘어가요) */
export async function removeJSON(pathname: string): Promise<void> {
  if (!useBlob) return fs.rm(path.join(LOCAL_DIR, pathname), { force: true });
  await del(pathname);
}

/** prefix 아래 JSON 파일을 전부 읽어옵니다 (예: letters/minsu/) */
export async function readAll<T>(prefix: string): Promise<T[]> {
  if (!useBlob) {
    try {
      const dir = path.join(LOCAL_DIR, prefix);
      const files = await fs.readdir(dir);
      return Promise.all(
        files.filter((f) => f.endsWith(".json")).map(async (f) =>
          JSON.parse(await fs.readFile(path.join(dir, f), "utf8")),
        ),
      );
    } catch {
      return [];
    }
  }
  const out: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    const items = await Promise.all(page.blobs.map((b) => readJSON<T>(b.pathname)));
    items.forEach((x) => x && out.push(x));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}
