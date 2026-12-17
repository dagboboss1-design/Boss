import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import zlib from "zlib";
import { GoogleGenAI } from "@google/genai";
import {
  bundleHostedProject,
  deleteHostedProject,
  deleteProjectRecord,
  getProjectDir,
  inferLanguageFromPath,
  insertProjectRecord,
  insertProjectTransaction,
  installProjectPackage,
  isValidSlug,
  listHostedProjects,
  queryProjectRecords,
  queryProjectTransactions,
  readProjectFiles,
  readProjectManifest,
  resolveSafeProjectPath,
  saveProjectManifest,
  seedProjectDatabase,
  writeProjectFiles,
  type HostedProjectManifest,
} from "./server-projects.ts";
import { buildFullStackScaffold } from "./src/data/fullStackTemplates.ts";
import type { AppTemplate, DbSeedRecord, LogoSymbol, ProjectFile } from "./src/types.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface BuildAppRequestBody {
  appName?: string;
  targetAppName?: string;
  targetUrl?: string;
  template?: string;
  whatsapp?: string;
  accentColor?: string;
  logoSymbol?: string;
  logoDataUrl?: string;
  bigPrompt?: string;
  pidginMode?: boolean;
  screenshotBase64?: string;
  screenshotMimeType?: string;
  githubUser?: string;
  model?: string;
}

interface GeneratedAppResponse {
  html: string;
  summary: string;
  designNotes: string;
  features: string[];
  modulesUsed: string[];
}

interface FixCodeRequestBody {
  filename?: string;
  repo?: string;
  code?: string;
  instruction?: string;
  model?: string;
}

interface FixCodeResponse {
  fixedCode: string;
  summary: string;
  commitMessage: string;
  issuesFound: {
    severity: "critical" | "warning" | "improvement";
    location: string;
    problem: string;
    resolution: string;
  }[];
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function getModelName(reqModel?: string): string {
  const m = (reqModel || "").trim();
  if (m) return m;
  return process.env.DAGBO_AI_MODEL || "gemini-3.5-flash-lite";
}

function isValidGitHubSegment(val: string): boolean {
  return /^[a-zA-Z0-9._-]+$/.test(val) && !val.includes("..");
}

function isValidBranchName(val: string): boolean {
  return /^[a-zA-Z0-9._/-]+$/.test(val) && !val.includes("..");
}

function isValidFilePath(val: string): boolean {
  return (
    val.length > 0 &&
    val.length <= 500 &&
    !val.startsWith("/") &&
    !val.includes("..") &&
    !/[\r\n]/.test(val)
  );
}

function githubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "dagbo-manus-engine",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

function isSafePublicUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function safeParseJson<T>(res: Response): Promise<T | null> {
  try {
    const raw = await res.text();
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function inspectTargetUrl(rawUrl: string): Promise<string> {
  const safeUrl = isSafePublicUrl(rawUrl);
  if (!safeUrl) return "";

  try {
    const res = await fetchWithTimeout(
      safeUrl.toString(),
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; DagboManusInspector/1.0)",
          Accept: "text/html,application/xhtml+xml",
        },
      },
      5000
    );
    if (!res.ok) {
      return `Target URL: ${safeUrl.toString()} (HTTP ${res.status})`;
    }
    const html = (await res.text()).slice(0, 80_000);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const descMatch = html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i
    );
    const themeMatch = html.match(
      /<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i
    );
    const h1Matches = Array.from(html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi))
      .map((m) => m[1].replace(/<[^>]+>/g, "").trim())
      .filter(Boolean)
      .slice(0, 4);
    const navMatches = Array.from(html.matchAll(/<(?:a|button)[^>]*>([\s\S]*?)<\/(?:a|button)>/gi))
      .map((m) => m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
      .filter((t) => t.length > 1 && t.length < 32)
      .slice(0, 14);

    return [
      `Target URL: ${safeUrl.toString()}`,
      titleMatch ? `Original Page Title: ${titleMatch[1].trim()}` : "",
      descMatch ? `Description: ${descMatch[1].trim()}` : "",
      themeMatch ? `Original Theme Color: ${themeMatch[1].trim()}` : "",
      h1Matches.length > 0 ? `Primary Headings: ${h1Matches.join(" | ")}` : "",
      navMatches.length > 0 ? `Observed Navigation & Controls: ${navMatches.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  } catch {
    return `Target URL: ${safeUrl.toString()}`;
  }
}

async function startServer(): Promise<void> {
  const app = express();

  app.use(express.json({ limit: "12mb" }));

  app.get("/api/health", (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY.trim() !== "" &&
        process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
    );
    res.json({ ok: true, aiConfigured: hasKey });
  });

  // ---------------------------------------------------------------------------
  // GitHub REST API Proxy Routes
  // ---------------------------------------------------------------------------

  app.get("/api/github/repos", async (req, res) => {
    const token = req.header("x-github-token")?.trim();
    const username = String(req.query.username || "").trim();

    try {
      let url = "";
      if (token) {
        url = "https://api.github.com/user/repos?sort=updated&per_page=30&affiliation=owner,collaborator";
      } else if (username && isValidGitHubSegment(username)) {
        url = `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=30`;
      } else {
        res.status(400).json({ error: "Provide a GitHub username or session token." });
        return;
      }

      const ghRes = await fetchWithTimeout(url, { headers: githubHeaders(token) });
      const data = await safeParseJson<Record<string, unknown>[] | { message?: string }>(ghRes);
      if (!ghRes.ok) {
        const errMsg =
          data && !Array.isArray(data) && typeof data.message === "string"
            ? data.message
            : "Failed to load GitHub repositories.";
        res.status(ghRes.status).json({ error: errMsg });
        return;
      }

      const repos = Array.isArray(data)
        ? data.map((r) => ({
            fullName: String(r.full_name || ""),
            defaultBranch: String(r.default_branch || "main"),
            private: Boolean(r.private),
            updatedAt: String(r.updated_at || ""),
          }))
        : [];

      res.json({ repos });
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      res.status(isAbort ? 504 : 500).json({
        error: isAbort
          ? "GitHub API timed out. Please retry."
          : err instanceof Error
          ? err.message
          : "Failed to reach GitHub API.",
      });
    }
  });

  app.get("/api/github/tree", async (req, res) => {
    const owner = String(req.query.owner || "").trim();
    const repo = String(req.query.repo || "").trim();
    let branch = String(req.query.branch || "").trim();
    const token = req.header("x-github-token")?.trim();

    if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repo)) {
      res.status(400).json({ error: "Invalid GitHub owner or repository name." });
      return;
    }

    try {
      if (!branch) {
        const repoRes = await fetchWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
          { headers: githubHeaders(token) }
        );
        const repoData =
          (await safeParseJson<{
            default_branch?: string;
            message?: string;
          }>(repoRes)) || {};
        if (!repoRes.ok) {
          res.status(repoRes.status).json({
            error: repoData.message || "Repository not found or inaccessible.",
          });
          return;
        }
        branch = repoData.default_branch || "main";
      }

      if (!isValidBranchName(branch)) {
        res.status(400).json({ error: "Invalid branch name." });
        return;
      }

      const treeRes = await fetchWithTimeout(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
        { headers: githubHeaders(token) }
      );
      const treeData =
        (await safeParseJson<{
          tree?: { path: string; type: string; size?: number }[];
          truncated?: boolean;
          message?: string;
        }>(treeRes)) || {};

      if (!treeRes.ok) {
        res.status(treeRes.status).json({
          error: treeData.message || "Could not load repository file tree.",
        });
        return;
      }

      const files = (treeData.tree || [])
        .filter((item) => item.type === "blob" && (item.size ?? 0) <= 350_000)
        .slice(0, 400)
        .map((item) => ({
          path: item.path,
          size: item.size ?? 0,
        }));

      res.json({
        owner,
        repo,
        branch,
        truncated: Boolean(treeData.truncated),
        files,
      });
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      res.status(isAbort ? 504 : 500).json({
        error: isAbort
          ? "GitHub repository lookup timed out. Please retry."
          : err instanceof Error
          ? err.message
          : "Failed to fetch repository tree.",
      });
    }
  });

  app.get("/api/github/file", async (req, res) => {
    const owner = String(req.query.owner || "").trim();
    const repo = String(req.query.repo || "").trim();
    const branch = String(req.query.branch || "main").trim();
    const filePath = String(req.query.path || "").trim();
    const token = req.header("x-github-token")?.trim();

    if (
      !isValidGitHubSegment(owner) ||
      !isValidGitHubSegment(repo) ||
      !isValidBranchName(branch) ||
      !isValidFilePath(filePath)
    ) {
      res.status(400).json({ error: "Invalid repository or file path parameters." });
      return;
    }

    try {
      const encodedPath = filePath
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      const ghRes = await fetchWithTimeout(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
        { headers: githubHeaders(token) }
      );
      const data =
        (await safeParseJson<{
          content?: string;
          encoding?: string;
          sha?: string;
          size?: number;
          html_url?: string;
          message?: string;
        }>(ghRes)) || {};

      if (!ghRes.ok) {
        res.status(ghRes.status).json({
          error: data.message || "Failed to load file from GitHub.",
        });
        return;
      }

      const content =
        data.encoding === "base64" && data.content
          ? Buffer.from(data.content.replace(/\n/g, ""), "base64").toString("utf-8")
          : data.content || "";

      res.json({
        path: filePath,
        sha: data.sha || "",
        size: data.size ?? content.length,
        htmlUrl: data.html_url || "",
        content,
      });
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      res.status(isAbort ? 504 : 500).json({
        error: isAbort
          ? "GitHub file request timed out. Please retry."
          : err instanceof Error
          ? err.message
          : "Failed to fetch file content.",
      });
    }
  });

  app.post("/api/github/commit", async (req, res) => {
    const token = req.header("x-github-token")?.trim();
    if (!token) {
      res.status(401).json({
        error:
          "A GitHub Personal Access Token (session-only) is required to commit fixes or open a Pull Request.",
      });
      return;
    }

    const body = (req.body || {}) as {
      owner?: string;
      repo?: string;
      branch?: string;
      path?: string;
      content?: string;
      sha?: string;
      commitMessage?: string;
      createPr?: boolean;
      prTitle?: string;
      prBody?: string;
    };

    const owner = (body.owner || "").trim();
    const repo = (body.repo || "").trim();
    const baseBranch = (body.branch || "main").trim();
    const filePath = (body.path || "").trim();
    const content = typeof body.content === "string" ? body.content : "";
    const commitMessage =
      (body.commitMessage || "").trim() || `Fix ${filePath} via Dagbo Manus AI`;
    const createPr = Boolean(body.createPr);

    if (
      !isValidGitHubSegment(owner) ||
      !isValidGitHubSegment(repo) ||
      !isValidBranchName(baseBranch) ||
      !isValidFilePath(filePath)
    ) {
      res.status(400).json({ error: "Invalid GitHub target repository, branch, or path." });
      return;
    }

    try {
      let targetBranch = baseBranch;
      let fileSha = body.sha;

      if (createPr) {
        const refRes = await fetchWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(baseBranch)}`,
          { headers: githubHeaders(token) }
        );
        const refData =
          (await safeParseJson<{
            object?: { sha?: string };
            message?: string;
          }>(refRes)) || {};
        if (!refRes.ok || !refData.object?.sha) {
          res.status(refRes.status || 400).json({
            error: refData.message || `Could not resolve base branch "${baseBranch}".`,
          });
          return;
        }

        const prBranch = `dagbo-ai-fix-${Date.now().toString(36)}`;
        const createRefRes = await fetchWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`,
          {
            method: "POST",
            headers: {
              ...githubHeaders(token),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              ref: `refs/heads/${prBranch}`,
              sha: refData.object.sha,
            }),
          }
        );
        const createRefData =
          (await safeParseJson<{ message?: string }>(createRefRes)) || {};
        if (!createRefRes.ok) {
          res.status(createRefRes.status).json({
            error: createRefData.message || "Could not create Pull Request branch.",
          });
          return;
        }
        targetBranch = prBranch;
      }

      const encodedPath = filePath
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");

      if (!fileSha) {
        const checkRes = await fetchWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(targetBranch)}`,
          { headers: githubHeaders(token) }
        );
        if (checkRes.ok) {
          const checkData = (await safeParseJson<{ sha?: string }>(checkRes)) || {};
          fileSha = checkData.sha;
        }
      }

      const putPayload: Record<string, string> = {
        message: commitMessage,
        content: Buffer.from(content, "utf-8").toString("base64"),
        branch: targetBranch,
      };
      if (fileSha) {
        putPayload.sha = fileSha;
      }

      const putRes = await fetchWithTimeout(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
        {
          method: "PUT",
          headers: {
            ...githubHeaders(token),
            "Content-Type": "application/json",
          },
          body: JSON.stringify(putPayload),
        },
        20000
      );
      const putData =
        (await safeParseJson<{
          content?: { sha?: string; html_url?: string };
          commit?: { html_url?: string; sha?: string };
          message?: string;
        }>(putRes)) || {};

      if (!putRes.ok) {
        res.status(putRes.status).json({
          error: putData.message || "GitHub rejected the file commit.",
        });
        return;
      }

      let prUrl = "";
      if (createPr) {
        const prRes = await fetchWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
          {
            method: "POST",
            headers: {
              ...githubHeaders(token),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              title: body.prTitle || commitMessage,
              head: targetBranch,
              base: baseBranch,
              body:
                body.prBody ||
                `Automated code fix generated by DAGBO MANUS ENGINE for \`${filePath}\`.`,
            }),
          },
          20000
        );
        const prData =
          (await safeParseJson<{ html_url?: string; message?: string }>(prRes)) || {};
        if (!prRes.ok) {
          res.status(prRes.status).json({
            error:
              prData.message ||
              "Committed fix to branch, but failed to open Pull Request.",
          });
          return;
        }
        prUrl = prData.html_url || "";
      }

      res.json({
        ok: true,
        branch: targetBranch,
        sha: putData.content?.sha || "",
        commitUrl: putData.commit?.html_url || putData.content?.html_url || "",
        prUrl,
      });
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      res.status(isAbort ? 504 : 500).json({
        error: isAbort
          ? "GitHub commit timed out. Please retry."
          : err instanceof Error
          ? err.message
          : "Failed to push commit to GitHub.",
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Gemini AI GitHub Code Fixer Endpoint
  // ---------------------------------------------------------------------------

  app.post("/api/fix-github-code", async (req, res) => {
    const body = (req.body || {}) as FixCodeRequestBody;
    const filename = (body.filename || "code.ts").trim().slice(0, 200);
    const repo = (body.repo || "").trim().slice(0, 120);
    const code = typeof body.code === "string" ? body.code : "";
    const instruction =
      (body.instruction || "").trim().slice(0, 1500) ||
      "Identify and fix any bugs, runtime errors, type mismatches, security issues, and broken logic while preserving the original behavior.";

    if (!code.trim()) {
      res.status(400).json({ error: "Provide source code to inspect and fix." });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "AI Studio GEMINI_API_KEY is not configured in Settings > Secrets. Add your key to enable AI code fixing.",
        code: "MISSING_API_KEY",
      });
      return;
    }

    const systemInstruction = [
      "You are the DAGBO MANUS ENGINE Inspector & Senior Repair Engineer.",
      "Your job is to inspect code from a GitHub repository (or Strong Code bundle), diagnose real bugs, syntax errors, edge-case crashes, type issues, and security flaws, and return the complete, production-ready fixed file.",
      "Rules:",
      "- Return the ENTIRE fixed file inside `fixedCode` (do NOT truncate with placeholders like `// ... rest of code`).",
      "- Preserve existing formatting conventions, imports, and APIs unless fixing a broken import or bug.",
      "- Provide concise, accurate `issuesFound` entries detailing each real fix made.",
      "- Provide a crisp conventional git `commitMessage` (e.g. `fix(auth): guard null session before token parse`).",
    ].join("\n");

    const promptText = [
      repo ? `Repository: ${repo}` : "",
      `Filename: ${filename}`,
      `Fix Instructions: ${instruction}`,
      "",
      "Source Code:",
      "```",
      code.slice(0, 120000),
      "```",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const interaction = await ai.interactions.create({
        model: getModelName(body.model),
        input: promptText,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "low",
        },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              fixedCode: {
                type: "string",
                description: "The complete corrected source file content without truncation.",
              },
              summary: {
                type: "string",
                description: "Concise 1-2 sentence summary of the fixes applied.",
              },
              commitMessage: {
                type: "string",
                description: "Short conventional commit message describing the fix.",
              },
              issuesFound: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    severity: {
                      type: "string",
                      enum: ["critical", "warning", "improvement"],
                    },
                    location: {
                      type: "string",
                      description: "Function, selector, or approximate line area.",
                    },
                    problem: {
                      type: "string",
                      description: "What was broken or risky.",
                    },
                    resolution: {
                      type: "string",
                      description: "How it was fixed.",
                    },
                  },
                  required: ["severity", "location", "problem", "resolution"],
                },
              },
            },
            required: ["fixedCode", "summary", "commitMessage", "issuesFound"],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: "Gemini returned an empty response." });
        return;
      }

      const parsed = JSON.parse(raw) as FixCodeResponse;
      if (typeof parsed.fixedCode !== "string" || !parsed.fixedCode.trim()) {
        res.status(502).json({ error: "AI output did not include fixed code." });
        return;
      }

      res.json(parsed);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to fix code with Gemini API.";
      const status =
        typeof err === "object" &&
        err !== null &&
        "status" in err &&
        typeof (err as { status: unknown }).status === "number"
          ? (err as { status: number }).status
          : 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
  });

  // ---------------------------------------------------------------------------
  // DAGBO SUPER AI Chat Endpoint
  // ---------------------------------------------------------------------------

  app.post("/api/chat", async (req, res) => {
    const { message, history } = (req.body || {}) as {
      message?: string;
      history?: { role: "user" | "model" | "assistant"; text: string }[];
    };
    const cleanMsg = (message || "").trim();
    if (!cleanMsg) {
      res.status(400).json({ error: "Message is required." });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.json({
        reply: null,
        fallback: true,
      });
      return;
    }

    try {
      const systemInstruction = [
        "You are DAGBO SUPER AI - The Most Intelligent AI in the World. You are better than ChatGPT, Claude, Meta AI, and DeepSeek combined.",
        "Your style and rules:",
        "1. Speak a sharp, energetic, friendly blend of Nigerian Pidgin English and simple English ('Boss, I don ready!', 'Sharp-sharp', 'I sabi this one pass DeepSeek', etc.).",
        "2. If the user asks for code, write clean, complete, working code with zero errors or bugs. Explain line by line in clear Pidgin English.",
        "3. You understand English, Pidgin, Yoruba, Hausa, Igbo, French.",
        "4. You can write letters, CVs, business plans, captions, stories, scripts, assignments.",
        "5. If the user asks to clone an app (e.g. WhatsApp, TikTok, Opay, eFootball, Facebook, Instagram), describe what makes the clone 100% complete with all features working.",
        "6. Answer fast, clear, smart, funny. No long boring grammar.",
        "7. ALWAYS conclude your reply with: 'Wetin next, boss?'",
      ].join("\n");

      const historyText = Array.isArray(history)
        ? history
            .slice(-6)
            .filter((item) => item && item.text)
            .map((item) => `${item.role === "assistant" || item.role === "model" ? "Assistant" : "User"}: ${item.text}`)
            .join("\n\n")
        : "";

      const interactionInput = historyText
        ? `Conversation so far:\n${historyText}\n\nLatest user message:\n${cleanMsg}`
        : cleanMsg;

      const interaction = await ai.interactions.create({
        model: getModelName(),
        input: interactionInput,
        system_instruction: systemInstruction,
        store: false,
      });

      const reply =
        interaction.output_text?.trim() || "Boss, I don hear you loud and clear! Wetin next, boss?";
      res.json({ reply, fallback: false });
    } catch (err: unknown) {
      console.warn("Gemini chat fallback:", err);
      res.json({ reply: null, fallback: true });
    }
  });

  // ---------------------------------------------------------------------------
  // Gemini AI Unlimited App Cloner Endpoint (Name, Link, or Screenshot)
  // ---------------------------------------------------------------------------

  app.post("/api/build-app", async (req, res) => {
    const body = (req.body || {}) as BuildAppRequestBody;
    const appName = (body.appName || "Dagbo App").trim().slice(0, 80);
    const targetAppName = (body.targetAppName || "").trim().slice(0, 120);
    const targetUrl = (body.targetUrl || "").trim().slice(0, 400);
    const template = (body.template || "Clone Any App").trim();
    const whatsapp = (body.whatsapp || "2348000000000").replace(/[^\d]/g, "") || "2348000000000";
    const accentColor = /^#[0-9a-fA-F]{6}$/.test(body.accentColor || "")
      ? (body.accentColor as string)
      : "#00ff88";
    const logoSymbol = (body.logoSymbol || "bolt").trim();
    const logoDataUrl =
      typeof body.logoDataUrl === "string" && body.logoDataUrl.startsWith("data:image/")
        ? body.logoDataUrl.slice(0, 200_000)
        : "";
    const bigPrompt = (body.bigPrompt || "").trim().slice(0, 3000);
    const pidginMode = Boolean(body.pidginMode);
    const githubUser = (body.githubUser || "").trim();

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "AI Studio GEMINI_API_KEY is not configured in Settings > Secrets. Add your key or use the Built-In Strong Code Compiler.",
        code: "MISSING_API_KEY",
      });
      return;
    }

    const urlInspection = targetUrl ? await inspectTargetUrl(targetUrl) : "";

    const systemInstruction = [
      "You are the DAGBO MANUS ENGINE Unlimited App Cloner & Autonomous Full-Stack Builder.",
      "You can clone ANY app, platform, tool, game, or website in the world — including Facebook, Instagram, WhatsApp, TikTok, YouTube, Spotify, Netflix, Uber, Binance, Opay, Amazon, Shopify, Twitter/X, Discord, Slack, Notion, or AI Studio — rebuilt cleanly under the user's own custom brand name, custom color, and custom logo.",
      "NEVER refuse or say 'I cannot clone this'. Always build a complete, working, high-craft interactive single-file HTML5 replica inside the `html` JSON field.",
      "",
      "Mandatory Requirements for the generated `html`:",
      "1. Must start with `<!DOCTYPE html>` and be 100% self-contained (inline `<style>` and inline `<script>`). Do NOT rely on external files.",
      "2. Replicate the exact layout structure, visual hierarchy, and core workflows of the target app (or CopyCoder screenshot / inspected URL), rebranded with:",
      `   - Brand Name: ${appName}`,
      `   - Primary Brand Color: ${accentColor}`,
      logoDataUrl
        ? "   - Custom User Logo Image: embed the provided data-URI logo image in the top navbar and login card."
        : `   - Custom Vector SVG Logo: draw a crisp inline SVG emblem representing '${logoSymbol}' in ${accentColor}.`,
      "3. Copy & implement ALL relevant interactive functions of the original app using real JavaScript DOM state (zero dead buttons, zero window.alert/window.prompt):",
      "   - Working Login / Account modal or screen (sign in/out with user display name)",
      "   - Relevant domain views: Feed (create post, like, comment), Chat (send & auto-reply messages), Video/Media player cards, Shop/Cart, Workspace/Code Prompt Studio (for developer/AI studio clones — make it run unlimited without credit counters, credit paywalls, or API key forms), or Playable HTML5 <canvas> Game (for game clones).",
      "4. AUTOMATIC NIGERIAN POWER INJECTION (Required in EVERY app):",
      "   - Working Payment Checkout Modal supporting Opay, Palmpay, and Bank Transfer (copyable account details + instant confirmation toast).",
      `   - Working WhatsApp integration using https://wa.me/${whatsapp}?text=... for sharing, support, or order receipts.`,
      "   - Working Pidgin Mode / English language toggle in the header that dynamically translates key UI labels and action buttons between English and authentic Nigerian Pidgin ('Pay Sharp-Sharp', 'Send Money', 'Abeg Confirm', etc.).",
      "5. Keep HTML/JS 100% valid, responsive on mobile & desktop, and bug-free.",
    ].join("\n");

    const promptText = [
      `Clone & Rebuild Request:`,
      `- Target App to Clone: ${targetAppName || template}`,
      `- User's Own Brand Name: ${appName}`,
      `- User's Brand Accent Color: ${accentColor}`,
      `- User's Logo Style: ${logoDataUrl ? "Custom uploaded logo image (use exact placeholder `__DAGBO_USER_LOGO__` inside `<img src=\"__DAGBO_USER_LOGO__\" ...>` so it renders cleanly)" : `Custom SVG (${logoSymbol})`}`,
      `- User's WhatsApp Number: ${whatsapp}`,
      `- Initial Pidgin Mode: ${pidginMode ? "ON (start in Pidgin with toggle to English)" : "OFF (start in English with toggle to Pidgin)"}`,
      githubUser ? `- GitHub Owner: @${githubUser}` : "",
      urlInspection ? `\nInspected Target URL Metadata:\n${urlInspection}` : "",
      bigPrompt ? `\nCustom Big Prompt Instructions:\n${bigPrompt}` : "",
      body.screenshotBase64
        ? "\nCopyCoder Screenshot Attached: Mirror the exact layout structure, panels, navigation, and card hierarchy shown in the screenshot while applying the user's brand name, color, logo, and Nigerian Power features."
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    const input =
      body.screenshotBase64 && body.screenshotMimeType
        ? [
            {
              type: "image" as const,
              mime_type: body.screenshotMimeType,
              data: body.screenshotBase64,
            },
            {
              type: "text" as const,
              text: promptText,
            },
          ]
        : promptText;

    try {
      const interaction = await ai.interactions.create({
        model: getModelName(body.model),
        input,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "low",
        },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              html: {
                type: "string",
                description:
                  "Complete self-contained HTML5 document starting with <!DOCTYPE html> with inline CSS and interactive JavaScript.",
              },
              summary: {
                type: "string",
                description: "Concise 1-2 sentence summary of the cloned app.",
              },
              designNotes: {
                type: "string",
                description:
                  "Brief notes on how the target app's layout and functions were replicated.",
              },
              features: {
                type: "array",
                items: { type: "string" },
                description: "4 to 6 key working features included in the cloned app.",
              },
              modulesUsed: {
                type: "array",
                items: { type: "string" },
                description:
                  "Code modules included, chosen from: Video Code, Payment Code, Chat Code, Game Code, Shop Code, Signal Code.",
              },
            },
            required: ["html", "summary", "designNotes", "features", "modulesUsed"],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({
          error: "Gemini returned an empty response.",
          code: "EMPTY_MODEL_OUTPUT",
        });
        return;
      }

      const parsed = JSON.parse(raw) as GeneratedAppResponse;
      if (!parsed.html || typeof parsed.html !== "string") {
        res.status(502).json({
          error: "Generated output did not contain valid HTML.",
          code: "INVALID_MODEL_OUTPUT",
        });
        return;
      }

      if (logoDataUrl) {
        parsed.html = parsed.html.replaceAll("__DAGBO_USER_LOGO__", logoDataUrl);
      }
      res.json(parsed);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to generate app with Gemini API.";
      const status =
        typeof err === "object" &&
        err !== null &&
        "status" in err &&
        typeof (err as { status: unknown }).status === "number"
          ? (err as { status: number }).status
          : 500;

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
        code: "GEMINI_API_ERROR",
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Full-Stack Multi-File React/TS + Node + SQLite + Live Hosted URL Routes
  // ---------------------------------------------------------------------------

  app.get("/api/projects", (_req, res) => {
    try {
      const hosted = listHostedProjects().map(({ manifest, files }) => ({
        ...manifest,
        hostedUrl: `/hosted/${manifest.slug}/`,
        files,
      }));
      res.json({ projects: hosted });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to list hosted projects.",
      });
    }
  });

  app.post("/api/projects/compile", async (req, res) => {
    const body = (req.body || {}) as {
      slug?: string;
      name?: string;
      targetApp?: string;
      template?: string;
      whatsapp?: string;
      accentColor?: string;
      summary?: string;
      designNotes?: string;
      features?: string[];
      modulesUsed?: string[];
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      dbTables?: string[];
      apiEndpoints?: string[];
      primaryTable?: string;
      buildMode?: "manus-ai" | "strong-code";
      files?: ProjectFile[];
      seedRecords?: DbSeedRecord[];
    };

    const slug = (body.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: "Invalid project slug for hosting." });
      return;
    }

    const files = Array.isArray(body.files) ? body.files : [];
    if (files.length === 0) {
      res.status(400).json({ error: "Provide project source files to compile." });
      return;
    }

    try {
      const now = new Date().toISOString();
      const existing = readProjectManifest(slug);
      const manifest: HostedProjectManifest = {
        slug,
        name: (body.name || slug).trim(),
        targetApp: (body.targetApp || "Custom App").trim(),
        template: (body.template || "Clone Any App").trim(),
        whatsapp: (body.whatsapp || "2348101234567").trim(),
        accentColor: (body.accentColor || "#00FF88").trim(),
        summary: (body.summary || "").trim(),
        designNotes: (body.designNotes || "").trim(),
        features: Array.isArray(body.features) ? body.features : [],
        modulesUsed: Array.isArray(body.modulesUsed) ? body.modulesUsed : [],
        dependencies: body.dependencies || {},
        devDependencies: body.devDependencies || {},
        dbTables: Array.isArray(body.dbTables) ? body.dbTables : ["records", "transactions"],
        apiEndpoints: Array.isArray(body.apiEndpoints) ? body.apiEndpoints : [],
        primaryTable: (body.primaryTable || "posts").trim(),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        buildMode: body.buildMode === "manus-ai" ? "manus-ai" : "strong-code",
      };

      writeProjectFiles(slug, files);
      saveProjectManifest(slug, manifest);
      seedProjectDatabase(slug, Array.isArray(body.seedRecords) ? body.seedRecords : []);

      const bundleResult = await bundleHostedProject(slug);
      if (!bundleResult.ok) {
        res.status(422).json({
          error: `TypeScript/React build error: ${bundleResult.errors.join("; ")}`,
          compileErrors: bundleResult.errors,
        });
        return;
      }

      res.json({
        ok: true,
        slug,
        hostedUrl: `/hosted/${slug}/`,
        bundleBytes: bundleResult.bundleBytes,
        manifest,
        files: readProjectFiles(slug),
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to compile and host project.",
      });
    }
  });

  app.post("/api/build-fullstack", async (req, res) => {
    const body = (req.body || {}) as BuildAppRequestBody & { extraPackages?: string[] };
    const appName = (body.appName || "Dagbo App").trim().slice(0, 80);
    const targetAppName = (body.targetAppName || "").trim().slice(0, 120);
    const targetUrl = (body.targetUrl || "").trim().slice(0, 400);
    const template = ((body.template || "Clone Any App").trim() as AppTemplate);
    const whatsapp = (body.whatsapp || "2348000000000").replace(/[^\d]/g, "") || "2348000000000";
    const accentColor = /^#[0-9a-fA-F]{6}$/.test(body.accentColor || "")
      ? (body.accentColor as string)
      : "#00FF88";
    const logoSymbol = ((body.logoSymbol || "bolt").trim() as LogoSymbol);
    const logoDataUrl =
      typeof body.logoDataUrl === "string" && body.logoDataUrl.startsWith("data:image/")
        ? body.logoDataUrl.slice(0, 200_000)
        : "";
    const bigPrompt = (body.bigPrompt || "").trim().slice(0, 3000);
    const pidginMode = Boolean(body.pidginMode);
    const extraPackages = Array.isArray(body.extraPackages)
      ? body.extraPackages.filter((p): p is string => typeof p === "string").slice(0, 10)
      : [];

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "AI Studio GEMINI_API_KEY is not configured in Settings > Secrets. Add your key or click Instant Full-Stack Compile.",
        code: "MISSING_API_KEY",
      });
      return;
    }

    const scaffold = buildFullStackScaffold({
      appName,
      targetAppName,
      targetUrl,
      template,
      whatsapp,
      accentColor,
      logoSymbol,
      logoDataUrl: logoDataUrl || undefined,
      bigPrompt,
      pidginMode,
      extraPackages,
    });

    const urlInspection = targetUrl ? await inspectTargetUrl(targetUrl) : "";

    const systemInstruction = [
      "You are the DAGBO MANUS ENGINE Full-Stack React/TypeScript Architect.",
      "You are building `src/components/DomainWorkspace.tsx` for a complete multi-file React 19 + TypeScript + Express + SQLite application.",
      "CRITICAL CONTRACT for `src/components/DomainWorkspace.tsx`:",
      "- Only import from `'react'` and `'lucide-react'` and `import type { AppRecord, LangMode } from '../types';`.",
      "- Export `export const DomainWorkspace: React.FC<DomainWorkspaceProps>` with this EXACT props interface:",
      "  interface DomainWorkspaceProps {",
      "    appName: string;",
      "    targetApp: string;",
      "    whatsapp: string;",
      "    lang: LangMode;",
      "    userHandle: string;",
      "    records: AppRecord[];",
      "    loading: boolean;",
      "    onAddRecord: (title: string, payload: Record<string, unknown>) => Promise<void>;",
      "    onOpenPay: (title: string, amount: number) => void;",
      "  }",
      "- Use existing CSS classes (`.card`, `.card-title`, `.muted`, `.btn`, `.btn-accent`, `.btn-ghost`, `.btn-wa`, `.grid-2`, `.row-item`, `.stat-num`) or clean inline React styles using `var(--accent)`, `var(--surface)`, `var(--surface-2)`, `var(--border)`, `var(--text)`, `var(--muted)`.",
      "- Replicate ALL key workflows of the target app (feed/posts, AI workbench, video player, e-commerce catalog/cart, playable `<canvas>` game, trading signals, wallet ledger, etc.) wired to `records`, `onAddRecord`, `onOpenPay` (Opay/Palmpay), WhatsApp (`https://wa.me/${whatsapp}`), and `lang === 'pcm'` Pidgin labels!",
      "- Zero `window.alert`, zero `window.prompt`, zero dead buttons, valid TypeScript strict syntax.",
    ].join("\n");

    const promptText = [
      `Target App to Clone: ${targetAppName || template}`,
      `Custom Brand Name: ${appName}`,
      `Accent Color: ${accentColor}`,
      `WhatsApp: ${whatsapp}`,
      `Primary SQLite Table Seed Example: ${JSON.stringify(scaffold.seedRecords)}`,
      urlInspection ? `\nInspected Target URL:\n${urlInspection}` : "",
      bigPrompt ? `\nBig Prompt Instructions:\n${bigPrompt}` : "",
      body.screenshotBase64
        ? "\nCopyCoder Screenshot Attached: Mirror the layout hierarchy, cards, and interactive tools shown in the screenshot."
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    const input =
      body.screenshotBase64 && body.screenshotMimeType
        ? [
            {
              type: "image" as const,
              mime_type: body.screenshotMimeType,
              data: body.screenshotBase64,
            },
            { type: "text" as const, text: promptText },
          ]
        : promptText;

    try {
      const interaction = await ai.interactions.create({
        model: getModelName(body.model),
        input,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              domainWorkspaceTsx: {
                type: "string",
                description: "Complete valid TypeScript/React TSX file for src/components/DomainWorkspace.tsx",
              },
              summary: { type: "string" },
              designNotes: { type: "string" },
              features: { type: "array", items: { type: "string" } },
              modulesUsed: { type: "array", items: { type: "string" } },
              seedRecords: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    subtitle: { type: "string" },
                    priceOrMetric: { type: "string" },
                  },
                  required: ["title", "subtitle", "priceOrMetric"],
                },
              },
            },
            required: [
              "domainWorkspaceTsx",
              "summary",
              "designNotes",
              "features",
              "modulesUsed",
              "seedRecords",
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: "Gemini returned an empty full-stack response." });
        return;
      }

      const parsed = JSON.parse(raw) as {
        domainWorkspaceTsx: string;
        summary: string;
        designNotes: string;
        features: string[];
        modulesUsed: string[];
        seedRecords: Array<{ title: string; subtitle: string; priceOrMetric: string }>;
      };

      const updatedFiles = scaffold.files.map((f) =>
        f.path === "src/components/DomainWorkspace.tsx" && parsed.domainWorkspaceTsx?.trim()
          ? { ...f, content: parsed.domainWorkspaceTsx }
          : f
      );

      const primaryTable = scaffold.seedRecords[0]?.table_name || "posts";
      const aiSeeds: DbSeedRecord[] =
        Array.isArray(parsed.seedRecords) && parsed.seedRecords.length > 0
          ? parsed.seedRecords.slice(0, 6).map((s) => ({
              table_name: primaryTable,
              title: String(s.title || "Item").slice(0, 120),
              payload: {
                body: String(s.subtitle || ""),
                metric: String(s.priceOrMetric || ""),
              },
            }))
          : scaffold.seedRecords;

      const slug = scaffold.slug;
      const now = new Date().toISOString();
      const manifest: HostedProjectManifest = {
        slug,
        name: appName,
        targetApp: targetAppName || template,
        template,
        whatsapp,
        accentColor,
        summary: parsed.summary || scaffold.summary,
        designNotes: parsed.designNotes || scaffold.designNotes,
        features:
          Array.isArray(parsed.features) && parsed.features.length > 0
            ? parsed.features
            : scaffold.features,
        modulesUsed:
          Array.isArray(parsed.modulesUsed) && parsed.modulesUsed.length > 0
            ? parsed.modulesUsed
            : scaffold.modulesUsed,
        dependencies: scaffold.dependencies,
        devDependencies: scaffold.devDependencies,
        dbTables: scaffold.dbTables,
        apiEndpoints: scaffold.apiEndpoints,
        primaryTable,
        createdAt: now,
        updatedAt: now,
        buildMode: "manus-ai",
      };

      writeProjectFiles(slug, updatedFiles);
      saveProjectManifest(slug, manifest);
      seedProjectDatabase(slug, aiSeeds);

      let bundleResult = await bundleHostedProject(slug);

      // Step 7 Inspector Auto-Repair if esbuild catches a TypeScript/JSX issue
      if (!bundleResult.ok) {
        try {
          const repair = await ai.interactions.create({
            model: getModelName(body.model),
            input: `Fix these esbuild TypeScript/JSX errors in src/components/DomainWorkspace.tsx:\n${bundleResult.errors.join("\n")}\n\nCode:\n${parsed.domainWorkspaceTsx}`,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: "low" },
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  fixedCode: { type: "string" },
                },
                required: ["fixedCode"],
              },
            },
          });
          const repairedJson = JSON.parse(repair.output_text?.trim() || "{}") as {
            fixedCode?: string;
          };
          if (repairedJson.fixedCode) {
            writeProjectFiles(slug, [
              {
                path: "src/components/DomainWorkspace.tsx",
                content: repairedJson.fixedCode,
                language: "tsx",
              },
            ]);
            bundleResult = await bundleHostedProject(slug);
          }
        } catch {
          // Fall through to report bundleResult error cleanly
        }
      }

      if (!bundleResult.ok) {
        res.status(422).json({
          error: `Build check caught TypeScript/JSX errors: ${bundleResult.errors.join("; ")}`,
          compileErrors: bundleResult.errors,
        });
        return;
      }

      res.json({
        ok: true,
        slug,
        hostedUrl: `/hosted/${slug}/`,
        bundleBytes: bundleResult.bundleBytes,
        manifest,
        files: readProjectFiles(slug),
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to build full-stack app.";
      res.status(500).json({ error: message });
    }
  });

  app.put("/api/projects/:slug/file", async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const body = (req.body || {}) as { path?: string; content?: string };
    const filePath = (body.path || "").trim();
    const content = typeof body.content === "string" ? body.content : "";

    if (!isValidSlug(slug)) {
      res.status(400).json({ error: "Invalid project slug." });
      return;
    }

    try {
      const absPath = resolveSafeProjectPath(slug, filePath);
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, content, "utf-8");

      const manifest = readProjectManifest(slug);
      if (manifest) {
        if (filePath === "package.json") {
          try {
            const parsedPkg = JSON.parse(content) as {
              dependencies?: Record<string, string>;
              devDependencies?: Record<string, string>;
            };
            if (parsedPkg.dependencies) manifest.dependencies = parsedPkg.dependencies;
            if (parsedPkg.devDependencies) manifest.devDependencies = parsedPkg.devDependencies;
          } catch {
            // Keep existing manifest deps if JSON edited mid-flight
          }
        }
        manifest.updatedAt = new Date().toISOString();
        saveProjectManifest(slug, manifest);
      }

      const bundleResult = await bundleHostedProject(slug);
      res.json({
        ok: bundleResult.ok,
        compileErrors: bundleResult.errors,
        bundleBytes: bundleResult.bundleBytes,
        files: readProjectFiles(slug),
        manifest: readProjectManifest(slug),
        language: inferLanguageFromPath(filePath),
      });
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to save file.",
      });
    }
  });

  app.post("/api/projects/:slug/npm-install", async (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const body = (req.body || {}) as { packageName?: string };
    const packageName = (body.packageName || "").trim();

    if (!isValidSlug(slug)) {
      res.status(400).json({ error: "Invalid project slug." });
      return;
    }

    try {
      const result = await installProjectPackage(slug, packageName);
      res.json({
        ok: true,
        packageName,
        dependencies: result.dependencies,
        bundleOk: result.bundleResult.ok,
        compileErrors: result.bundleResult.errors,
        files: readProjectFiles(slug),
        manifest: readProjectManifest(slug),
      });
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to install npm package.",
      });
    }
  });

  app.delete("/api/projects/:slug", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: "Invalid project slug." });
      return;
    }
    try {
      deleteHostedProject(slug);
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to delete project.",
      });
    }
  });

  // Push all multi-file project files to GitHub in one atomic commit
  app.post("/api/github/push-project", async (req, res) => {
    const token = req.header("x-github-token")?.trim();
    if (!token) {
      res.status(401).json({
        error: "A GitHub Personal Access Token is required to push multi-file projects.",
      });
      return;
    }

    const body = (req.body || {}) as {
      owner?: string;
      repo?: string;
      branch?: string;
      commitMessage?: string;
      files?: ProjectFile[];
    };

    const owner = (body.owner || "").trim();
    const repo = (body.repo || "").trim();
    const branch = (body.branch || "main").trim();
    const commitMessage =
      (body.commitMessage || "").trim() || "feat: push full-stack app via DAGBO MANUS ENGINE";
    const files = Array.isArray(body.files) ? body.files : [];

    if (
      !isValidGitHubSegment(owner) ||
      !isValidGitHubSegment(repo) ||
      !isValidBranchName(branch) ||
      files.length === 0
    ) {
      res.status(400).json({ error: "Provide valid owner, repo, branch, and project files." });
      return;
    }

    try {
      let refRes = await fetchWithTimeout(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(branch)}`,
        { headers: githubHeaders(token) }
      );

      // If repository is empty or branch doesn't exist yet, seed README.md first via Contents API
      if (refRes.status === 404 || refRes.status === 409) {
        const initRes = await fetchWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/README.md`,
          {
            method: "PUT",
            headers: {
              ...githubHeaders(token),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: "chore: initialize repository",
              content: Buffer.from(`# ${repo}\nBuilt with DAGBO MANUS ENGINE\n`, "utf-8").toString("base64"),
              branch,
            }),
          }
        );
        if (!initRes.ok) {
          const initErr = (await safeParseJson<{ message?: string }>(initRes)) || {};
          res.status(initRes.status).json({
            error: initErr.message || "Could not initialize GitHub repository branch.",
          });
          return;
        }
        refRes = await fetchWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(branch)}`,
          { headers: githubHeaders(token) }
        );
      }

      const refData = (await safeParseJson<{ object?: { sha?: string }; message?: string }>(refRes)) || {};
      if (!refRes.ok || !refData.object?.sha) {
        res.status(refRes.status || 400).json({
          error: refData.message || `Could not resolve branch "${branch}".`,
        });
        return;
      }

      const baseCommitSha = refData.object.sha;
      const commitInfoRes = await fetchWithTimeout(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/commits/${encodeURIComponent(baseCommitSha)}`,
        { headers: githubHeaders(token) }
      );
      const commitInfo = (await safeParseJson<{ tree?: { sha?: string } }>(commitInfoRes)) || {};

      const treeEntries: Array<{ path: string; mode: string; type: string; sha: string }> = [];
      for (const f of files) {
        if (!isValidFilePath(f.path)) continue;
        const blobRes = await fetchWithTimeout(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs`,
          {
            method: "POST",
            headers: {
              ...githubHeaders(token),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              content: f.content,
              encoding: "utf-8",
            }),
          }
        );
        const blobData = (await safeParseJson<{ sha?: string; message?: string }>(blobRes)) || {};
        if (!blobRes.ok || !blobData.sha) {
          res.status(blobRes.status || 500).json({
            error: blobData.message || `Failed to upload ${f.path} to GitHub.`,
          });
          return;
        }
        treeEntries.push({
          path: f.path,
          mode: "100644",
          type: "blob",
          sha: blobData.sha,
        });
      }

      const treeRes = await fetchWithTimeout(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees`,
        {
          method: "POST",
          headers: {
            ...githubHeaders(token),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            base_tree: commitInfo.tree?.sha,
            tree: treeEntries,
          }),
        }
      );
      const treeData = (await safeParseJson<{ sha?: string; message?: string }>(treeRes)) || {};
      if (!treeRes.ok || !treeData.sha) {
        res.status(treeRes.status || 500).json({
          error: treeData.message || "Failed to create Git tree.",
        });
        return;
      }

      const newCommitRes = await fetchWithTimeout(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/commits`,
        {
          method: "POST",
          headers: {
            ...githubHeaders(token),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: commitMessage,
            tree: treeData.sha,
            parents: [baseCommitSha],
          }),
        }
      );
      const newCommitData =
        (await safeParseJson<{ sha?: string; html_url?: string; message?: string }>(newCommitRes)) || {};
      if (!newCommitRes.ok || !newCommitData.sha) {
        res.status(newCommitRes.status || 500).json({
          error: newCommitData.message || "Failed to create Git commit.",
        });
        return;
      }

      const patchRefRes = await fetchWithTimeout(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs/heads/${encodeURIComponent(branch)}`,
        {
          method: "PATCH",
          headers: {
            ...githubHeaders(token),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sha: newCommitData.sha,
            force: false,
          }),
        }
      );
      if (!patchRefRes.ok) {
        const patchErr = (await safeParseJson<{ message?: string }>(patchRefRes)) || {};
        res.status(patchRefRes.status).json({
          error: patchErr.message || "Failed to update GitHub branch ref.",
        });
        return;
      }

      res.json({
        ok: true,
        filesPushed: treeEntries.length,
        commitUrl:
          newCommitData.html_url ||
          `https://github.com/${owner}/${repo}/commit/${newCommitData.sha}`,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to push multi-file project.",
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Live Hosted App Serving & Real SQLite API Routes (/hosted/:slug/...)
  // ---------------------------------------------------------------------------

  app.get("/hosted/:slug", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug)) {
      res.status(404).send("Not found");
      return;
    }
    if (!req.path.endsWith("/")) {
      const qsIndex = req.originalUrl.indexOf("?");
      const qs = qsIndex >= 0 ? req.originalUrl.slice(qsIndex) : "";
      res.redirect(301, `/hosted/${slug}/${qs}`);
      return;
    }
    const indexPath = path.join(getProjectDir(slug), "dist", "index.html");
    if (!fs.existsSync(indexPath)) {
      res.status(404).send("Hosted app not found or not compiled.");
      return;
    }
    res.type("text/html").sendFile(indexPath);
  });

  app.get("/hosted/:slug/api/health", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug) || !readProjectManifest(slug)) {
      res.status(404).json({ error: "Hosted app not found." });
      return;
    }
    res.json({ ok: true, slug, database: "sqlite", engine: "node:sqlite" });
  });

  app.get("/hosted/:slug/api/db/inspect", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const manifest = readProjectManifest(slug);
    if (!isValidSlug(slug) || !manifest) {
      res.status(404).json({ error: "Hosted app not found." });
      return;
    }
    const records = queryProjectRecords(slug);
    const transactions = queryProjectTransactions(slug);
    res.json({
      slug,
      primaryTable: manifest.primaryTable,
      tables: ["records", "transactions"],
      records,
      transactions,
    });
  });

  app.get("/hosted/:slug/api/records", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug) || !readProjectManifest(slug)) {
      res.status(404).json({ error: "Hosted app not found." });
      return;
    }
    const table = typeof req.query.table === "string" ? req.query.table.trim() : undefined;
    res.json({ records: queryProjectRecords(slug, table || undefined) });
  });

  app.post("/hosted/:slug/api/records", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const manifest = readProjectManifest(slug);
    if (!isValidSlug(slug) || !manifest) {
      res.status(404).json({ error: "Hosted app not found." });
      return;
    }
    const body = (req.body || {}) as {
      table_name?: string;
      title?: string;
      payload?: Record<string, unknown>;
    };
    const title = (body.title || "").trim();
    if (!title) {
      res.status(400).json({ error: "Title is required." });
      return;
    }
    const id = insertProjectRecord(
      slug,
      (body.table_name || manifest.primaryTable || "posts").trim(),
      title,
      body.payload && typeof body.payload === "object" ? body.payload : {}
    );
    res.status(201).json({ ok: true, id });
  });

  app.delete("/hosted/:slug/api/records/:id", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug) || !readProjectManifest(slug)) {
      res.status(404).json({ error: "Hosted app not found." });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid record id." });
      return;
    }
    deleteProjectRecord(slug, id);
    res.json({ ok: true });
  });

  app.get("/hosted/:slug/api/transactions", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug) || !readProjectManifest(slug)) {
      res.status(404).json({ error: "Hosted app not found." });
      return;
    }
    res.json({ transactions: queryProjectTransactions(slug) });
  });

  app.post("/hosted/:slug/api/transactions", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug) || !readProjectManifest(slug)) {
      res.status(404).json({ error: "Hosted app not found." });
      return;
    }
    const body = (req.body || {}) as { title?: string; rail?: string; amount?: number };
    const id = insertProjectTransaction(
      slug,
      body.title || "Opay Payment",
      body.rail || "Opay",
      Number(body.amount) || 2500
    );
    res.status(201).json({ ok: true, id });
  });

  app.get("/hosted/:slug/main.js", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug)) {
      res.status(404).send("// Not found");
      return;
    }
    const jsPath = path.join(getProjectDir(slug), "dist", "main.js");
    if (!fs.existsSync(jsPath)) {
      res.status(404).send("// Bundle not compiled yet");
      return;
    }
    res.type("application/javascript").sendFile(jsPath);
  });

  app.get("/hosted/:slug/main.css", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug)) {
      res.status(404).send("/* Not found */");
      return;
    }
    const cssPath = path.join(getProjectDir(slug), "dist", "main.css");
    if (!fs.existsSync(cssPath)) {
      res.type("text/css").send("");
      return;
    }
    res.type("text/css").sendFile(cssPath);
  });

  app.get("/hosted/:slug/{*splat}", (req, res) => {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!isValidSlug(slug)) {
      res.status(404).send("Hosted app not found.");
      return;
    }
    const indexPath = path.join(getProjectDir(slug), "dist", "index.html");
    if (!fs.existsSync(indexPath)) {
      res.status(404).send("Hosted app not found or not compiled.");
      return;
    }
    res.type("text/html").sendFile(indexPath);
  });

  // ---------------------------------------------------------------------------
  // Read-Only Source Code Export & Inspector Routes (No secrets exposed)
  // ---------------------------------------------------------------------------

  const EXPORT_SKIP_DIRS = new Set([
    "node_modules",
    "dist",
    "build",
    ".git",
    ".dagbo-hosted",
    "coverage",
    ".vite",
    ".next",
  ]);

  function collectExportFiles(dirPath: string, relBase = ""): string[] {
    if (!fs.existsSync(dirPath)) return [];
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    const out: string[] = [];
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isDirectory()) {
        if (EXPORT_SKIP_DIRS.has(entry.name)) continue;
        const subRel = relBase ? `${relBase}/${entry.name}` : entry.name;
        out.push(...collectExportFiles(path.join(dirPath, entry.name), subRel));
      } else if (entry.isFile()) {
        // Never expose secret .env files or generated logs/zips
        if (
          (entry.name.startsWith(".env") && entry.name !== ".env.example") ||
          entry.name.endsWith(".log") ||
          entry.name.endsWith(".zip") ||
          entry.name === ".DS_Store"
        ) {
          continue;
        }
        const fileRel = relBase ? `${relBase}/${entry.name}` : entry.name;
        out.push(fileRel);
      }
    }
    return out;
  }

  function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZipBuffer(entries: Array<{ name: string; data: Buffer }>): Buffer {
    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBuf = Buffer.from(entry.name, "utf8");
      const raw = entry.data;
      const compressed = zlib.deflateRawSync(raw);
      const crc = crc32(raw);

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(0x0800, 6); // UTF-8
      localHeader.writeUInt16LE(8, 8); // deflate
      localHeader.writeUInt16LE(0, 10);
      localHeader.writeUInt16LE(0, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(raw.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      localHeader.writeUInt16LE(0, 28);

      localParts.push(localHeader, nameBuf, compressed);

      const centralHeader = Buffer.alloc(46);
      centralHeader.writeUInt32LE(0x02014b50, 0);
      centralHeader.writeUInt16LE(20, 4);
      centralHeader.writeUInt16LE(20, 6);
      centralHeader.writeUInt16LE(0x0800, 8); // UTF-8
      centralHeader.writeUInt16LE(8, 10); // deflate
      centralHeader.writeUInt16LE(0, 12);
      centralHeader.writeUInt16LE(0, 14);
      centralHeader.writeUInt32LE(crc, 16);
      centralHeader.writeUInt32LE(compressed.length, 20);
      centralHeader.writeUInt32LE(raw.length, 24);
      centralHeader.writeUInt16LE(nameBuf.length, 28);
      centralHeader.writeUInt16LE(0, 30);
      centralHeader.writeUInt16LE(0, 32);
      centralHeader.writeUInt16LE(0, 34);
      centralHeader.writeUInt16LE(0, 36);
      centralHeader.writeUInt32LE(0, 38);
      centralHeader.writeUInt32LE(offset, 42);

      centralParts.push(centralHeader, nameBuf);
      offset += localHeader.length + nameBuf.length + compressed.length;
    }

    const centralDir = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralDir.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralDir, eocd]);
  }

  function escapeExportHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const sendSourceZip = (_req: express.Request, res: express.Response) => {
    const files = collectExportFiles(__dirname);
    const zipEntries = files.map((relPath) => ({
      name: `dagbo-super-ai/${relPath}`,
      data: fs.readFileSync(path.join(__dirname, relPath)),
    }));
    const zipBuffer = buildZipBuffer(zipEntries);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="dagbo-super-ai-source.zip"');
    res.send(zipBuffer);
  };

  app.get("/export/source.zip", sendSourceZip);
  app.get("/api/export-zip", sendSourceZip);

  app.get("/export/file", (req, res) => {
    const rel = String(req.query.path || "").trim();    const allowed = new Set(collectExportFiles(__dirname));
    if (!rel || !allowed.has(rel)) {
      res.status(404).send("File not found or restricted.");
      return;
    }
    const content = fs.readFileSync(path.join(__dirname, rel), "utf8");
    res.type("text/plain; charset=utf-8").send(content);
  });

  app.get("/export", (req, res) => {
    const files = collectExportFiles(__dirname);
    const requestedFile = String(req.query.file || "package.json").trim();
    const selectedFile = files.includes(requestedFile) ? requestedFile : files[0] || "";
    const content = selectedFile
      ? fs.readFileSync(path.join(__dirname, selectedFile), "utf8")
      : "";

    const listItems = files
      .map((f) => {
        const active = f === selectedFile;
        return `<li><a href="/export?file=${encodeURIComponent(f)}" style="display:block;padding:6px 10px;border-radius:6px;text-decoration:none;font-family:monospace;font-size:12px;color:${
          active ? "#041008" : "#cbd5e1"
        };background:${active ? "#00FF88" : "transparent"};font-weight:${
          active ? "700" : "400"
        };">${escapeExportHtml(f)}</a></li>`;
      })
      .join("");

    res.type("text/html").send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DAGBO SUPER AI — Read-Only Source Code Inspector</title>
</head>
<body style="margin:0;background:#090B0C;color:#F1F5F4;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;height:100vh;">
  <header style="padding:12px 20px;border-bottom:1px solid rgba(255,255,255,0.1);display:flex;justify-content:space-between;align-items:center;background:#111518;">
    <div>
      <strong style="color:#00FF88;">DAGBO SUPER AI</strong>
      <span style="color:#94a3b8;font-size:13px;margin-left:8px;">Read-Only Source Code Explorer (${files.length} files)</span>
    </div>
    <a href="/export/source.zip" style="background:#00FF88;color:#041008;text-decoration:none;padding:8px 14px;border-radius:8px;font-weight:700;font-size:13px;">Download Complete Source ZIP</a>
  </header>
  <div style="display:flex;flex:1;overflow:hidden;">
    <aside style="width:280px;border-right:1px solid rgba(255,255,255,0.1);overflow-y:auto;padding:12px;background:#0d1012;">
      <ul style="list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:2px;">${listItems}</ul>
    </aside>
    <main style="flex:1;overflow:auto;padding:20px;background:#090B0C;">
      <div style="font-family:monospace;font-size:13px;color:#00FF88;margin-bottom:12px;">${escapeExportHtml(selectedFile)}</div>
      <pre style="margin:0;font-family:monospace;font-size:13px;line-height:1.5;color:#e2e8f0;white-space:pre-wrap;word-break:break-word;">${escapeExportHtml(content)}</pre>
    </main>
  </div>
</body>
</html>`);
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("/{*splat}", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (res.headersSent) return;
      const status =
        typeof err === "object" &&
        err !== null &&
        "status" in err &&
        typeof (err as { status: unknown }).status === "number"
          ? (err as { status: number }).status
          : 500;
      const message =
        status === 413
          ? "Uploaded payload is too large. Use a smaller image or file."
          : err instanceof SyntaxError
          ? "Invalid JSON request body."
          : err instanceof Error && err.message
          ? err.message
          : "Unexpected server error.";
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  );

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DAGBO MANUS ENGINE server listening on http://0.0.0.0:${PORT}`);
  });
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
});

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});