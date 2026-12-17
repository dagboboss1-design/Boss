import type { AppTemplate, LogoSymbol } from "../types";

interface StrongCodeInput {
  appName: string;
  targetAppName: string;
  template: AppTemplate;
  whatsapp: string;
  accentColor: string;
  logoSymbol: LogoSymbol;
  hasScreenshot: boolean;
  pidginMode: boolean;
  bigPrompt: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);

export function compileStrongCodeApp(input: StrongCodeInput): { html: string; summary: string } {
  const name = escapeHtml(input.appName || "My App");
  const target = escapeHtml(input.targetAppName || "your app");
  const accent = /^#[0-9a-f]{6}$/i.test(input.accentColor) ? input.accentColor : "#65e6a4";
  const wa = (input.whatsapp || "").replace(/\D/g, "");
  const prompt = escapeHtml(input.bigPrompt || "");
  const title = input.pidginMode ? "Your app don ready" : "Your app is ready";
  const summary = `A responsive single-page starter for ${input.targetAppName || input.template}. It includes working navigation, a local task list, and a WhatsApp contact action. External payments, live feeds, and third-party services require their own verified integrations.`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#090d0b"><title>${name}</title>
<style>
:root{color-scheme:dark;--accent:${accent};font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif}*{box-sizing:border-box}body{margin:0;background:#090d0b;color:#f4f7f5;min-height:100vh}header{padding:22px max(20px,calc((100vw - 980px)/2));border-bottom:1px solid #202a24;display:flex;justify-content:space-between;align-items:center;gap:16px}header strong{font-size:18px}main{max-width:980px;margin:auto;padding:56px 22px}.eyebrow{color:var(--accent);font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}.hero{font-size:clamp(34px,7vw,64px);line-height:1.03;max-width:760px;margin:14px 0}.muted{color:#a4b0a9;line-height:1.7}.actions{display:flex;gap:12px;flex-wrap:wrap;margin:28px 0}.btn{border:1px solid #344139;background:#141c17;color:#f5f7f6;padding:13px 17px;border-radius:12px;font-weight:700;cursor:pointer;text-decoration:none}.primary{background:var(--accent);color:#06110a;border-color:var(--accent)}.panel{margin-top:34px;border:1px solid #27332c;background:#101713;border-radius:18px;padding:22px}.row{display:flex;gap:10px;margin-top:14px}.row input{min-width:0;flex:1;background:#080e0a;border:1px solid #344139;color:white;border-radius:10px;padding:13px}.item{padding:12px 0;border-bottom:1px solid #27332c;display:flex;justify-content:space-between;gap:12px}.item:last-child{border:0}.small{font-size:12px;color:#84938a}@media(max-width:560px){main{padding-top:38px}.row{flex-direction:column}}
</style></head><body><header><strong>◈ ${name}</strong><span class="small">${target}</span></header><main><p class="eyebrow">DAGBO strong-code starter</p><h1 class="hero">${title}.</h1><p class="muted">A clean, mobile-first starting point for ${target}. Customize the sections and connect real services before using this in production.</p>
<div class="actions"><button class="btn primary" id="start">Get started</button>${wa ? `<a class="btn" href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">Contact on WhatsApp</a>` : ""}</div>
<section class="panel"><h2 style="margin:0 0 6px">Workspace</h2><p class="muted" style="margin:0">Add tasks or notes here. Items stay in this browser session.</p><div class="row"><input id="entry" placeholder="Add a task or note" maxlength="180"><button class="btn primary" id="add">Add</button></div><div id="list" aria-live="polite" style="margin-top:12px"></div></section>
<section class="panel"><h2 style="margin:0 0 8px">Build brief</h2><p class="muted">${prompt || "No extra instructions were provided."}</p><p class="small">Starter template only — no real payment processing or live data connection is implied.</p></section></main>
<script>
const entry=document.getElementById('entry'),list=document.getElementById('list');function add(){const value=entry.value.trim();if(!value)return;const row=document.createElement('div');row.className='item';const label=document.createElement('span');label.textContent=value;const done=document.createElement('button');done.className='btn';done.textContent='Done';done.onclick=()=>row.remove();row.append(label,done);list.prepend(row);entry.value=''}document.getElementById('add').onclick=add;entry.addEventListener('keydown',e=>{if(e.key==='Enter')add()});document.getElementById('start').onclick=()=>document.querySelector('.panel').scrollIntoView({behavior:'smooth'});
</script></body></html>`;
  return { html, summary };
}
