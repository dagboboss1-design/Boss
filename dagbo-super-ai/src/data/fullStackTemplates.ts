import type { AppTemplate, DbSeedRecord, LogoSymbol, ProjectFile } from "../types";

interface FullStackScaffoldInput {
  appName: string;
  targetAppName: string;
  targetUrl: string;
  template: AppTemplate;
  whatsapp: string;
  accentColor: string;
  logoSymbol: LogoSymbol;
  logoDataUrl?: string;
  bigPrompt: string;
  pidginMode: boolean;
  extraPackages: string[];
}

export function buildFullStackScaffold(input: FullStackScaffoldInput) {
  const slug = (input.appName || "dagbo-app").toLowerCase().normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "dagbo-app";
  const table = input.template.includes("Shop") || input.template.includes("Opay") ? "products"
    : input.template.includes("Trading") ? "signals" : "posts";
  const seedRecords: DbSeedRecord[] = [
    { table_name: table, title: "Welcome", payload: { body: `Welcome to ${input.appName}`, status: "active" } },
    { table_name: table, title: "Getting started", payload: { body: "Customize this workspace to your needs.", status: "draft" } },
  ];
  const accent = /^#[0-9a-f]{6}$/i.test(input.accentColor) ? input.accentColor : "#65e6a4";
  const workspace = `import React, { useState } from "react";
import { Plus, CheckCircle2, MessageCircle } from "lucide-react";
import type { AppRecord, LangMode } from "../types";

interface DomainWorkspaceProps {
  appName: string;
  targetApp: string;
  whatsapp: string;
  lang: LangMode;
  userHandle: string;
  records: AppRecord[];
  loading: boolean;
  onAddRecord: (title: string, payload: Record<string, unknown>) => Promise<void>;
  onOpenPay: (title: string, amount: number) => void;
}

export const DomainWorkspace: React.FC<DomainWorkspaceProps> = ({ appName, targetApp, whatsapp, records, loading, onAddRecord }) => {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    const clean = title.trim();
    if (!clean || saving) return;
    setSaving(true);
    try { await onAddRecord(clean, { body: clean, status: "active" }); setTitle(""); }
    finally { setSaving(false); }
  };
  return <section className="card">
    <div className="card-title">{appName || targetApp} workspace</div>
    <p className="muted">Your generated workspace is ready to customize. Records are saved through the app database.</p>
    <div className="row-item" style={{display:"flex",gap:8,alignItems:"center"}}>
      <input aria-label="New item" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Add a post, item or note" />
      <button className="btn btn-accent" disabled={loading || saving || !title.trim()} onClick={submit}><Plus size={16}/> Add</button>
    </div>
    <div style={{marginTop:14}}>{records.map(record => <article className="row-item" key={record.id}><strong>{record.title}</strong><span className="muted">{String(record.payload?.body || "")}</span></article>)}</div>
    {whatsapp ? <a className="btn btn-wa" href={`https://wa.me/${whatsapp.replace(/\\D/g,"")}`} target="_blank" rel="noreferrer"><MessageCircle size={16}/> WhatsApp</a> : null}
  </section>;
};
`;
  const files: ProjectFile[] = [
    { path: "src/components/DomainWorkspace.tsx", content: workspace, language: "tsx" },
    { path: "README.md", content: `# ${input.appName}\n\nGenerated starter for ${input.targetAppName || input.template}. Review integrations, security, and data handling before production use.\n\nOriginal brief: ${input.bigPrompt || "Not provided"}\n\nTarget URL: ${input.targetUrl || "Not provided"}\n\nWhatsApp: ${input.whatsapp || "Not configured"}\n`, language: "markdown" },
  ];
  return {
    slug, files, seedRecords,
    summary: `A full-stack starter for ${input.targetAppName || input.template}, with a React workspace and persisted records.`,
    designNotes: `Mobile-first workspace using the selected accent color ${accent}. Validate all external integrations before production.`,
    features: ["Responsive workspace", "Create and view saved records", "WhatsApp contact link when configured"],
    modulesUsed: ["Chat Code", "Shop Code"],
    dependencies: { react: "^19.0.0", "lucide-react": "^0.546.0" },
    devDependencies: {},
    dbTables: [table],
    apiEndpoints: ["/api/projects/:slug/records"],
  };
}
