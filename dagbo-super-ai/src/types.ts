export type AppTemplate =
  | "Clone Any App"
  | "App Idea Enhancer"
  | "Clone TikTok"
  | "Clone Opay"
  | "Clone WhatsApp"
  | "Clone Shop App"
  | "Clone Game - Subway Style"
  | "Trading Signal App"
  | "Church App"
  | "School App";

export type CloneInputMode = "name" | "link" | "screenshot";

export type ProjectType = "fullstack" | "singlefile";

export type LogoSymbol =
  | "bolt"
  | "crown"
  | "flame"
  | "globe"
  | "layers"
  | "shield"
  | "play"
  | "wallet";

export type CodeModuleName =
  | "Video Code"
  | "Payment Code"
  | "Chat Code"
  | "Game Code"
  | "Shop Code"
  | "Signal Code";

export type SkillStatus = "pending" | "running" | "done" | "error";

export interface SkillStep {
  id: number;
  role: string;
  label: string;
  status: SkillStatus;
  detail: string;
}

export interface ProjectFile {
  path: string;
  content: string;
  language: string;
}

export interface DbSeedRecord {
  table_name: string;
  title: string;
  payload: Record<string, unknown>;
}

export interface DbRecordRow {
  id: number;
  table_name: string;
  title: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export type AppRecord = DbRecordRow;
export type LangMode = "en" | "pcm";

export interface DbTransactionRow {
  id: number;
  title: string;
  rail: string;
  amount: number;
  status: string;
  created_at: string;
}

export interface BuiltApp {
  id: string;
  name: string;
  targetApp: string;
  targetUrl?: string;
  slug: string;
  template: AppTemplate;
  projectType?: ProjectType;
  hostedUrl?: string;
  whatsapp: string;
  accentColor: string;
  logoSymbol: LogoSymbol;
  logoDataUrl?: string;
  bigPrompt: string;
  pidginMode: boolean;
  hasScreenshot: boolean;
  screenshotPreview?: string;
  createdAt: string;
  buildMode: "manus-ai" | "strong-code";
  summary: string;
  designNotes: string;
  features: string[];
  modulesUsed: CodeModuleName[];
  githubRepo?: string;
  githubCommitUrl?: string;
  html: string;
  files?: ProjectFile[];
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  dbTables?: string[];
  apiEndpoints?: string[];
}

export interface GitHubConnection {
  connected: boolean;
  username: string;
  defaultVisibility: "private" | "public";
  connectedAt?: string;
}

export interface GitHubRepoSummary {
  fullName: string;
  defaultBranch: string;
  private: boolean;
  updatedAt: string;
}

export interface GitHubFileEntry {
  path: string;
  size: number;
}

export interface CodeFixIssue {
  severity: "critical" | "warning" | "improvement";
  location: string;
  problem: string;
  resolution: string;
}

export interface CodeFixResult {
  fixedCode: string;
  summary: string;
  commitMessage: string;
  issuesFound: CodeFixIssue[];
}

export interface CodeModuleSnippet {
  id: CodeModuleName;
  title: string;
  category: string;
  summary: string;
  promptHook: string;
  code: string;
}