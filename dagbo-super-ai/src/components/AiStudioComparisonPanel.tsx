import React, { useState } from "react";
import { Award, CheckCircle2, Globe, Shield, Sparkles, Zap } from "lucide-react";

export const AiStudioComparisonPanel: React.FC = () => {
  const [compareTab, setCompareTab] = useState<"aistudio" | "manus">("manus");

  const aiStudioRows = [
    {
      feature: "App Cloning (Name, Link, Screenshot)",
      dagbo: "Instant Full Replica (Rebuilt with your brand, logo, color)",
      other: "Manual prompt engineering & custom coding required",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "Full-Stack Architecture",
      dagbo: "React 19 + TypeScript + Express + Persistent SQLite & Live URL",
      other: "Single-file HTML outputs or raw code snippets",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "Nigerian Power Integration",
      dagbo: "Built-in Opay, Palmpay, Bank Transfer, WhatsApp & Pidgin Mode",
      other: "None (Must be manually coded from scratch)",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "Autonomous Agent Pipeline",
      dagbo: "11 Skill Agents with QA self-test & inspector auto-repair",
      other: "Direct chat & prompt generation interface",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "GitHub Deployment",
      dagbo: "One-click atomic multi-file commit & repository push",
      other: "Manual export & CLI setup",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "Underlying AI Engine",
      dagbo: "Powered by Google Gemini models via secure server proxy",
      other: "Direct Google Gemini playground & model studio",
      winner: "Tie / Google AI Studio",
    },
  ];

  const manusRows = [
    {
      feature: "Clone ANY App in the World",
      dagbo: "Yes (Type name, paste link, or upload screenshot)",
      other: "Limited or unsupported (mostly scratch generation)",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "Nigerian Power (Opay, Palmpay, Pidgin)",
      dagbo: "Instant built-in checkout rails, WhatsApp & Pidgin toggle",
      other: "None (Western/generic UI defaults only)",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "Live Hosted Apps & SQLite DB",
      dagbo: "Instant /hosted/<slug>/ live URL with live SQLite backend",
      other: "Frontend-only preview or requires external database",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "11 Autonomous Skill Agents",
      dagbo: "Specialized pipeline: Scaffolder, QA, Inspector, Deployer",
      other: "Single chat model answering prompts",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "GitHub Multi-File Push",
      dagbo: "One-click atomic commit of all full-stack project files",
      other: "Manual zip download or git setup required",
      winner: "Dagbo Manus Engine",
    },
    {
      feature: "No Credit / No Paywalls",
      dagbo: "Unlimited builds with zero credit restrictions",
      other: "Strict monthly subscription or token limits",
      winner: "Dagbo Manus Engine",
    },
  ];

  const currentRows = compareTab === "manus" ? manusRows : aiStudioRows;

  return (
    <section className="rounded-xl border border-white/8 bg-[#111518] p-5 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-white/8 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#00FF88]/15 px-3 py-1 text-xs font-semibold text-[#00FF88]">
            <Award className="h-3.5 w-3.5" />
            Ranked #1 Universal App Cloner &amp; Full-Stack Builder
          </div>
          <h2 className="mt-2 font-display text-lg font-semibold text-white">
            Dagbo Manus Engine vs. Real Manus &amp; Other App Generators
          </h2>
          <p className="mt-0.5 text-xs text-neutral-400">
            Compare performance, cloning power, financial rails, and deployment against AI Studio and general AI builders (Bolt, v0, Lovable, Manus).
          </p>
        </div>

        <div className="flex rounded-lg border border-white/10 bg-[#090B0C] p-1">
          <button
            type="button"
            onClick={() => setCompareTab("manus")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              compareTab === "manus"
                ? "bg-[#00FF88] font-semibold text-[#05140B]"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            vs. Real Manus &amp; Bolt/v0
          </button>
          <button
            type="button"
            onClick={() => setCompareTab("aistudio")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              compareTab === "aistudio"
                ? "bg-[#0088FF] font-semibold text-white"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            vs. Google AI Studio
          </button>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-neutral-400">
              <th className="pb-3 font-semibold">Capability Dimension</th>
              <th className="pb-3 font-semibold text-[#00FF88]">Dagbo Manus Engine</th>
              <th className="pb-3 font-semibold text-neutral-300">
                {compareTab === "manus" ? "Real Manus / Bolt / v0 / Lovable" : "Google AI Studio"}
              </th>
              <th className="pb-3 font-semibold text-right">Advantage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6 text-neutral-300">
            {currentRows.map((row, idx) => (
              <tr key={idx} className="hover:bg-white/[0.02]">
                <td className="py-3 font-medium text-white">{row.feature}</td>
                <td className="py-3 text-[#A7FFD3]">{row.dagbo}</td>
                <td className="py-3 text-neutral-400">{row.other}</td>
                <td className="py-3 text-right font-semibold text-[#00FF88]">
                  {row.winner}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-[#00FF88]/30 bg-[#00FF88]/10 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Zap className="h-4 w-4 text-[#00FF88]" />
            Why Dagbo Manus Engine Dominates Other Generators
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-300">
            While other generators build generic apps from scratch, Dagbo Manus Engine gives you instant universal app cloning (name, link, screenshot), built-in Nigerian Power (Opay, Palmpay, WhatsApp, Pidgin Mode), live SQLite hosting, and an 11-agent autonomous pipeline with zero credit limits.
          </p>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#090B0C] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Shield className="h-4 w-4 text-[#0088FF]" />
            Enterprise-Grade Safeguards
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">
            Featuring strict database query parameterization, isolated workspace slugs, automatic esbuild TypeScript/JSX bundling checks, and secure session-bound GitHub token handling.
          </p>
        </div>
      </div>
    </section>
  );
};