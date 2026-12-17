import { build as esbuild } from "esbuild";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type {
  DbRecordRow,
  DbSeedRecord,
  DbTransactionRow,
  ProjectFile,
} from "./src/types.ts";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const HOSTED_ROOT = path.resolve(__dirname, ".dagbo-hosted");
const ROOT_NODE_MODULES = path.resolve(__dirname, "node_modules");

const dbPool = new Map<string, DatabaseSync>();

export interface HostedProjectManifest {
  slug: string;
  name: string;
  targetApp: string;
  template: string;
  whatsapp: string;
  accentColor: string;
  summary: string;
  designNotes: string;
  features: string[];
  modulesUsed: string[];
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  dbTables: string[];
  apiEndpoints: string[];
  primaryTable: string;
  createdAt: string;
  updatedAt: string;
  buildMode: "manus-ai" | "strong-code";
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,62}$/.test(slug) && !slug.includes("..");
}

export function isValidPackageSpec(spec: string): boolean {
  const trimmed = spec.trim();
  if (!trimmed || trimmed.length > 100) return false;
  return /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*(?:@[a-z0-9-._^~>=<]+)?$/.test(
    trimmed
  );
}

export function getProjectDir(slug: string): string {
  if (!isValidSlug(slug)) {
    throw new Error("Invalid project slug.");
  }
  const projectDir = path.resolve(HOSTED_ROOT, slug);
  if (!projectDir.startsWith(HOSTED_ROOT + path.sep)) {
    throw new Error("Project path escapes hosted root.");
  }
  return projectDir;
}

export function resolveSafeProjectPath(slug: string, relPath: string): string {
  const cleanRel = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !cleanRel ||
    cleanRel.length > 260 ||
    cleanRel.includes("..") ||
    cleanRel.includes("\0") ||
    cleanRel.startsWith("node_modules/") ||
    cleanRel.startsWith("data/") ||
    cleanRel.startsWith("dist/")
  ) {
    throw new Error(`Invalid project file path: ${relPath}`);
  }
  const projectDir = getProjectDir(slug);
  const resolved = path.resolve(projectDir, cleanRel);
  if (!resolved.startsWith(projectDir + path.sep)) {
    throw new Error(`Path escapes project directory: ${relPath}`);
  }
  return resolved;
}

export function inferLanguageFromPath(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".tsx")) return "tsx";
  if (lower.endsWith(".ts")) return "typescript";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".html")) return "html";
  if (lower.endsWith(".sql")) return "sql";
  if (lower.endsWith(".md")) return "markdown";
  return "text";
}

export function getProjectDb(slug: string): DatabaseSync {
  const existing = dbPool.get(slug);
  if (existing) return existing;

  const projectDir = getProjectDir(slug);
  const dataDir = path.join(projectDir, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "app.db");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_name TEXT NOT NULL,
      title TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      rail TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_records_table ON records(table_name);
  `);
  dbPool.set(slug, db);
  return db;
}

export function closeProjectDb(slug: string): void {
  const existing = dbPool.get(slug);
  if (existing) {
    try {
      existing.close();
    } catch {
      // ignore close errors
    }
    dbPool.delete(slug);
  }
}

export function seedProjectDatabase(slug: string, seedRecords: DbSeedRecord[]): void {
  const db = getProjectDb(slug);
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM records").get() as {
    cnt: number;
  };
  if ((countRow?.cnt || 0) === 0 && seedRecords.length > 0) {
    const insert = db.prepare(
      "INSERT INTO records (table_name, title, payload_json) VALUES (?, ?, ?)"
    );
    for (const row of seedRecords) {
      insert.run(
        String(row.table_name || "records").slice(0, 60),
        String(row.title || "Untitled").slice(0, 200),
        JSON.stringify(row.payload || {})
      );
    }
  }
}

export function queryProjectRecords(slug: string, tableName?: string): DbRecordRow[] {
  const db = getProjectDb(slug);
  const rows = tableName
    ? db
        .prepare(
          "SELECT id, table_name, title, payload_json, created_at FROM records WHERE table_name = ? ORDER BY id DESC LIMIT 100"
        )
        .all(tableName)
    : db
        .prepare(
          "SELECT id, table_name, title, payload_json, created_at FROM records ORDER BY id DESC LIMIT 100"
        )
        .all();

  return rows.map((r) => {
    const row = r as Record<string, unknown>;
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(String(row.payload_json || "{}")) as Record<string, unknown>;
    } catch {
      payload = {};
    }
    return {
      id: Number(row.id),
      table_name: String(row.table_name || "records"),
      title: String(row.title || ""),
      payload,
      created_at: String(row.created_at || ""),
    };
  });
}

export function insertProjectRecord(
  slug: string,
  tableName: string,
  title: string,
  payload: Record<string, unknown>
): number {
  const db = getProjectDb(slug);
  const res = db
    .prepare("INSERT INTO records (table_name, title, payload_json) VALUES (?, ?, ?)")
    .run(
      tableName.trim().slice(0, 60) || "records",
      title.trim().slice(0, 200),
      JSON.stringify(payload || {})
    );
  return Number(res.lastInsertRowid);
}

export function deleteProjectRecord(slug: string, id: number): void {
  const db = getProjectDb(slug);
  db.prepare("DELETE FROM records WHERE id = ?").run(id);
}

export function queryProjectTransactions(slug: string): DbTransactionRow[] {
  const db = getProjectDb(slug);
  const rows = db
    .prepare(
      "SELECT id, title, rail, amount, status, created_at FROM transactions ORDER BY id DESC LIMIT 50"
    )
    .all();
  return rows.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: Number(row.id),
      title: String(row.title || ""),
      rail: String(row.rail || "Opay"),
      amount: Number(row.amount || 0),
      status: String(row.status || "confirmed"),
      created_at: String(row.created_at || ""),
    };
  });
}

export function insertProjectTransaction(
  slug: string,
  title: string,
  rail: string,
  amount: number
): number {
  const db = getProjectDb(slug);
  const res = db
    .prepare(
      "INSERT INTO transactions (title, rail, amount, status) VALUES (?, ?, ?, 'confirmed')"
    )
    .run(
      title.trim().slice(0, 160) || "Payment",
      rail.trim().slice(0, 40) || "Opay",
      Math.max(1, Math.round(amount))
    );
  return Number(res.lastInsertRowid);
}

export function writeProjectFiles(slug: string, files: ProjectFile[]): void {
  const projectDir = getProjectDir(slug);
  fs.mkdirSync(projectDir, { recursive: true });
  for (const file of files) {
    const absPath = resolveSafeProjectPath(slug, file.path);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, file.content, "utf-8");
  }
}

export function readProjectFiles(slug: string): ProjectFile[] {
  const projectDir = getProjectDir(slug);
  if (!fs.existsSync(projectDir)) return [];
  const collected: ProjectFile[] = [];

  function walk(dir: string, prefix: string): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name === "node_modules" ||
        entry.name === "dist" ||
        entry.name === "data" ||
        entry.name === ".dagbo-manifest.json" ||
        entry.name.startsWith(".")
      ) {
        continue;
      }
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile()) {
        const content = fs.readFileSync(full, "utf-8");
        collected.push({
          path: rel,
          content,
          language: inferLanguageFromPath(rel),
        });
      }
    }
  }

  walk(projectDir, "");
  collected.sort((a, b) => a.path.localeCompare(b.path));
  return collected;
}

export function saveProjectManifest(
  slug: string,
  manifest: HostedProjectManifest
): void {
  const projectDir = getProjectDir(slug);
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(
    path.join(projectDir, ".dagbo-manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf-8"
  );
}

export function readProjectManifest(slug: string): HostedProjectManifest | null {
  if (!isValidSlug(slug)) return null;
  const projectDir = getProjectDir(slug);
  const manifestPath = path.join(projectDir, ".dagbo-manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as HostedProjectManifest;
  } catch {
    return null;
  }
}

export function listHostedProjects(): Array<{
  manifest: HostedProjectManifest;
  files: ProjectFile[];
}> {
  if (!fs.existsSync(HOSTED_ROOT)) return [];
  const entries = fs.readdirSync(HOSTED_ROOT, { withFileTypes: true });
  const results: Array<{ manifest: HostedProjectManifest; files: ProjectFile[] }> = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidSlug(entry.name)) continue;
    const manifest = readProjectManifest(entry.name);
    if (!manifest) continue;
    results.push({
      manifest,
      files: readProjectFiles(entry.name),
    });
  }
  results.sort((a, b) =>
    b.manifest.updatedAt.localeCompare(a.manifest.updatedAt)
  );
  return results;
}

export async function bundleHostedProject(slug: string): Promise<{
  ok: boolean;
  errors: string[];
  bundleBytes: number;
}> {
  const projectDir = getProjectDir(slug);
  const distDir = path.join(projectDir, "dist");
  fs.mkdirSync(distDir, { recursive: true });

  const mainTsx = path.join(projectDir, "src", "main.tsx");
  const appTsx = path.join(projectDir, "src", "App.tsx");
  const entry = fs.existsSync(mainTsx) ? mainTsx : appTsx;

  if (!fs.existsSync(entry)) {
    return { ok: false, errors: ["Missing src/main.tsx or src/App.tsx entry file."], bundleBytes: 0 };
  }

  const projectNodeModules = path.join(projectDir, "node_modules");
  const nodePaths = fs.existsSync(projectNodeModules)
    ? [projectNodeModules, ROOT_NODE_MODULES]
    : [ROOT_NODE_MODULES];

  try {
    await esbuild({
      entryPoints: [entry],
      bundle: true,
      outdir: distDir,
      entryNames: "main",
      format: "esm",
      platform: "browser",
      jsx: "automatic",
      minify: true,
      sourcemap: false,
      nodePaths,
      logLevel: "silent",
    });

    const jsPath = path.join(distDir, "main.js");
    const cssPath = path.join(distDir, "main.css");
    if (!fs.existsSync(cssPath)) {
      const srcCss = path.join(projectDir, "src", "styles.css");
      fs.writeFileSync(
        cssPath,
        fs.existsSync(srcCss) ? fs.readFileSync(srcCss, "utf-8") : "",
        "utf-8"
      );
    }

    const srcIndex = path.join(projectDir, "index.html");
    const manifest = readProjectManifest(slug);
    const title = manifest?.name || slug;
    const htmlContent = fs.existsSync(srcIndex)
      ? fs.readFileSync(srcIndex, "utf-8")
      : `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <link rel="stylesheet" href="./main.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./main.js"></script>
  </body>
</html>`;

    fs.writeFileSync(path.join(distDir, "index.html"), htmlContent, "utf-8");

    const bundleBytes = fs.existsSync(jsPath) ? fs.statSync(jsPath).size : 0;
    return { ok: true, errors: [], bundleBytes };
  } catch (err: unknown) {
    const errors: string[] = [];
    if (
      typeof err === "object" &&
      err !== null &&
      "errors" in err &&
      Array.isArray((err as { errors: unknown[] }).errors)
    ) {
      for (const e of (err as { errors: Array<{ text?: string; location?: { file?: string; line?: number } }> }).errors) {
        const loc = e.location?.file
          ? `${path.relative(projectDir, e.location.file)}:${e.location.line || 1} `
          : "";
        errors.push(`${loc}${e.text || "Compile error"}`);
      }
    } else if (err instanceof Error) {
      errors.push(err.message);
    } else {
      errors.push("Failed to bundle React/TypeScript project.");
    }
    return { ok: false, errors, bundleBytes: 0 };
  }
}

export async function installProjectPackage(
  slug: string,
  packageSpec: string
): Promise<{
  dependencies: Record<string, string>;
  bundleResult: { ok: boolean; errors: string[]; bundleBytes: number };
}> {
  if (!isValidPackageSpec(packageSpec)) {
    throw new Error(
      "Invalid npm package name. Use a standard name like zod, dayjs, or @tanstack/react-table."
    );
  }
  const projectDir = getProjectDir(slug);
  const pkgJsonPath = path.join(projectDir, "package.json");
  if (!fs.existsSync(pkgJsonPath)) {
    throw new Error("Project package.json not found.");
  }

  await execFileAsync(
    "npm",
    ["install", "--no-audit", "--no-fund", "--ignore-scripts", packageSpec.trim()],
    { cwd: projectDir, timeout: 45000 }
  );

  const pkgData = JSON.parse(fs.readFileSync(pkgJsonPath, "utf-8")) as {
    dependencies?: Record<string, string>;
  };
  const nextDeps = pkgData.dependencies || {};

  const manifest = readProjectManifest(slug);
  if (manifest) {
    manifest.dependencies = nextDeps;
    manifest.updatedAt = new Date().toISOString();
    saveProjectManifest(slug, manifest);
  }

  const bundleResult = await bundleHostedProject(slug);
  return { dependencies: nextDeps, bundleResult };
}

export function deleteHostedProject(slug: string): void {
  closeProjectDb(slug);
  const projectDir = getProjectDir(slug);
  if (fs.existsSync(projectDir)) {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
}