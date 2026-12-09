import path from "path";
import fs from "fs";

// File-based store: each saved app is one JSON file under DATA_DIR/apps/.
// Chosen over SQLite to avoid better-sqlite3's native binding, which is
// fragile across musl (alpine) / glibc builds. For a demo this is plenty.
const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const appsDir = path.join(dataDir, "apps");

function ensureDir() {
  fs.mkdirSync(appsDir, { recursive: true });
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function saveApp(html: string, title: string): string {
  ensureDir();
  const id = randomId();
  const record = { id, html, title, created_at: Date.now() };
  fs.writeFileSync(path.join(appsDir, `${id}.json`), JSON.stringify(record));
  return id;
}

export function setAppTitle(id: string, title: string): boolean {
  if (!/^[a-z0-9]{8}$/.test(id)) return false;
  const file = path.join(appsDir, `${id}.json`);
  if (!fs.existsSync(file)) return false;
  try {
    const r = JSON.parse(fs.readFileSync(file, "utf-8"));
    r.title = title;
    fs.writeFileSync(file, JSON.stringify(r));
    return true;
  } catch {
    return false;
  }
}

export function getApp(id: string) {
  // Guard against path traversal: id is 8 chars of [a-z0-9].
  if (!/^[a-z0-9]{8}$/.test(id)) return undefined;
  const file = path.join(appsDir, `${id}.json`);
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as {
      id: string;
      html: string;
      title: string;
      created_at: number;
    };
  } catch {
    return undefined;
  }
}

export function listApps(limit = 50) {
  ensureDir();
  const files = fs.readdirSync(appsDir).filter((f) => f.endsWith(".json"));
  const apps = files
    .map((f) => {
      try {
        const r = JSON.parse(fs.readFileSync(path.join(appsDir, f), "utf-8"));
        return { id: r.id, title: r.title, created_at: r.created_at };
      } catch {
        return null;
      }
    })
    .filter(Boolean) as { id: string; title: string; created_at: number }[];
  return apps.sort((a, b) => b.created_at - a.created_at).slice(0, limit);
}