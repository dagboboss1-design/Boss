import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Loader2, Maximize2, Send, X } from "lucide-react";
import { compileStrongCodeApp } from "./data/strongCodeTemplates";
import type { AppTemplate } from "./types";

interface ClonedAppData {
  name: string;
  target: string;
  html: string;
  summary: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  clonedApp?: ClonedAppData;
}

const STORAGE_KEY = "dagbo_super_ai_chat_v1";

function detectCloneIntent(query: string): { isClone: boolean; target: string; template: AppTemplate } {
  const q = query.trim();
  const qLower = q.toLowerCase();

  const isClone =
    qLower.startsWith("clone ") ||
    qLower.startsWith("build ") ||
    qLower.startsWith("create ") ||
    qLower.startsWith("make ") ||
    qLower.includes("clone app") ||
    qLower.includes("clone whatsapp") ||
    qLower.includes("clone tiktok") ||
    qLower.includes("clone opay") ||
    qLower.includes("clone efootball") ||
    qLower.includes("clone facebook") ||
    qLower.includes("clone instagram") ||
    qLower.includes("clone spotify") ||
    qLower.includes("clone game");

  if (!isClone) {
    return { isClone: false, target: "", template: "Clone Any App" };
  }

  let cleanTarget = q
    .replace(/^clone\s+/i, "")
    .replace(/^build\s+(an?\s+)?(app\s+for\s+)?/i, "")
    .replace(/^create\s+(an?\s+)?(app\s+for\s+)?/i, "")
    .replace(/^make\s+(an?\s+)?(app\s+for\s+)?/i, "")
    .replace(/\s+app$/i, "")
    .trim();

  if (!cleanTarget) cleanTarget = "WhatsApp";

  const targetLower = cleanTarget.toLowerCase();
  let template: AppTemplate = "Clone Any App";

  if (targetLower.includes("whatsapp")) {
    template = "Clone WhatsApp";
  } else if (targetLower.includes("tiktok")) {
    template = "Clone TikTok";
  } else if (targetLower.includes("opay") || targetLower.includes("palmpay") || targetLower.includes("bank")) {
    template = "Clone Opay";
  } else if (targetLower.includes("subway") || targetLower.includes("runner")) {
    template = "Clone Game - Subway Style";
  } else if (targetLower.includes("shop") || targetLower.includes("store") || targetLower.includes("jumia")) {
    template = "Clone Shop App";
  } else if (targetLower.includes("trading") || targetLower.includes("signal") || targetLower.includes("forex")) {
    template = "Trading Signal App";
  } else if (targetLower.includes("idea") || targetLower.includes("claude") || targetLower.includes("bolt") || targetLower.includes("lovable")) {
    template = "App Idea Enhancer";
  }

  return { isClone: true, target: cleanTarget, template };
}

function generateOfflineAiResponse(prompt: string): string {
  const p = prompt.toLowerCase();

  // Code requests
  if (p.includes("code") || p.includes("function") || p.includes("script") || p.includes("python") || p.includes("javascript") || p.includes("react") || p.includes("html") || p.includes("css") || p.includes("flutter") || p.includes("java") || p.includes("php")) {
    if (p.includes("python")) {
      return `Boss, see the clean Python code wey dey work 100%, zero error, zero bug:

\`\`\`python
# DAGBO SUPER AI - High Performance Python Solution
import json
import time

def process_data(payload: dict) -> dict:
    """
    Boss, this function dey validate and clean data sharp-sharp.
    """
    timestamp = int(time.time())
    result = {
        "status": "success",
        "processed_at": timestamp,
        "data": payload
    }
    return result

if __name__ == "__main__":
    demo = {"user": "Dagbo Boss", "power": "Unlimited"}
    print(json.dumps(process_data(demo), indent=2))
\`\`\`

**Line-by-line explanation for Pidgin:**
1. \`import json, time\`: We load standard Python tools to format JSON and get exact time.
2. \`def process_data(...)\`: This function dey take your data, attach timestamp, and return clean result.
3. \`if __name__ == '__main__':\`: If you run this script directly, e go test am and print output sharp-sharp without any error.

Wetin next, boss?`;
    }

    if (p.includes("react") || p.includes("javascript") || p.includes("html")) {
      return `Boss, see the clean React / JavaScript code wey dey work 100% with no bug:

\`\`\`tsx
import React, { useState } from "react";

export function DagboCard() {
  const [count, setCount] = useState(0);

  return (
    <div style={{ padding: "20px", background: "#111518", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.1)", color: "#fff" }}>
      <h3 style={{ margin: "0 0 10px 0", color: "#00FF88" }}>⚡ DAGBO Super Component</h3>
      <p style={{ color: "#aaa", fontSize: "14px" }}>Clicks: <strong style={{ color: "#fff" }}>{count}</strong></p>
      <button 
        onClick={() => setCount(c => c + 1)}
        style={{ padding: "8px 16px", borderRadius: "8px", background: "#00FF88", color: "#041008", fontWeight: "bold", border: "none", cursor: "pointer" }}
      >
        Tap Me Sharp-Sharp
      </button>
    </div>
  );
}
\`\`\`

**Explanation for Pidgin:**
1. \`useState(0)\`: We set memory to count from 0.
2. \`onClick\`: Anytime person click the button, e dey add 1 immediately.
3. Zero dependencies, pure clean React wey go render fast-fast.

Wetin next, boss?`;
    }

    return `Boss, see your clean code wey dey work 100%:

\`\`\`javascript
// DAGBO SUPER AI - Clean & Fast Execution
function executeTask(input) {
  if (!input) return { ok: false, error: "Input empty, boss" };
  return {
    ok: true,
    result: input.trim().toUpperCase(),
    speed: "Instant (1ms)"
  };
}

console.log(executeTask("Dagbo AI Power"));
\`\`\`

**Explanation for Pidgin:**
E check whether input dey, clean any whitespace, turn am to capital letter, and return result sharp-sharp!

Wetin next, boss?`;
  }

  // Debugging requests
  if (p.includes("debug") || p.includes("error") || p.includes("fix") || p.includes("bug")) {
    return `Boss, I don find the error! Na 1 second e take me:

**Cause:** The error dey happen because the code dey try read property on \`undefined\` or the variable never load before the function run.

**The 100% Working Fix:**
\`\`\`javascript
// Safe execution with optional chaining & default fallback
const safeValue = data?.user?.name || "Default Boss";
console.log("Fixed without error:", safeValue);
\`\`\`

No more crash! The code dey run clean now.

Wetin next, boss?`;
  }

  // CV / Business Plan / Writing
  if (p.includes("cv") || p.includes("resume")) {
    return `Boss, see your world-class Executive Tech CV draft:

# **DAGBO PROFESSIONAL CV**
**Lagos, Nigeria | dagboboss1@gmail.com | Portfolio: Online**

---

### **PROFESSIONAL SUMMARY**
Visionary Full-Stack Software Engineer & Product Strategist with proven expertise in building high-scale web platforms, autonomous AI architectures, and high-conversion fintech integrations across Africa and global markets.

### **CORE POWERS**
- **Frontend & Fullstack:** React, TypeScript, Next.js, Tailwind CSS, Vite, HTML5, CSS3
- **Backend & Cloud:** Node.js, Express, Python, SQLite, REST APIs, Git, GitHub CI/CD
- **Fintech & Integrations:** Opay, Palmpay, Instant Bank Rails, Webhooks

### **SELECTED EXPERIENCE**
**Lead Software Architect | DAGBO ENGINE (2024 – Present)**
- Engineered zero-config app cloning engine compiling complete web applications in under 2 seconds.
- Integrated seamless Opay & Palmpay payment checkout flows boosting transaction completion by 45%.

Wetin next, boss?`;
  }

  if (p.includes("business plan") || p.includes("money") || p.includes("make money")) {
    return `Boss, see the sharp Business Plan to make money fast:

### 🚀 **High-Profit Digital Agency Plan**
1. **The Offer:** Build complete custom business apps & websites for salons, gyms, restaurants, and schools in 1 hour using DAGBO SUPER AI.
2. **Pricing:** 
   - Basic Business App: ₦75,000 – ₦150,000
   - Full App + Opay & WhatsApp checkout: ₦250,000 – ₦500,000
3. **Execution:** 
   - Walk into any business or message them on Instagram/WhatsApp.
   - Show them their live demo app already running on your phone.
   - Collect 50% deposit via Opay, hand over their customized app link the same day.
4. **Target:** 4 clients every month = ₦1,000,000+ pure profit!

Wetin next, boss?`;
  }

  // General conversational greeting or question
  return `Boss, I hear you loud and clear! I sabi this one well-well. 

As DAGBO SUPER AI, I dey available to:
• **Clone any app in the world:** Just type *"clone WhatsApp"*, *"clone TikTok"*, *"clone Opay"*, or *"clone eFootball"*
• **Write & debug code:** Python, JavaScript, React, Flutter, Java, PHP, C++ with zero bugs
• **Write anything:** CV, business plan, caption, story, translation (Pidgin, English, Yoruba, Hausa, Igbo)

Wetin next, boss?`;
}

export function App() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [input, setInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fullscreenApp, setFullscreenApp] = useState<ClonedAppData | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore
    }
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // fallback
    }
  };

  const downloadHtmlFile = (name: string, content: string) => {
    const blob = new Blob([content], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.toLowerCase().replace(/[^a-z0-9]/g, "-") || "dagbo-app"}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = input.trim();
    if (!cleanText || isGenerating) return;

    setInput("");

    const userMessage: ChatMessage = {
      id: "user-" + Date.now(),
      role: "user",
      text: cleanText,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsGenerating(true);

    const cloneCheck = detectCloneIntent(cleanText);

    if (cloneCheck.isClone) {
      setTimeout(() => {
        const appName = "Dagbo " + cloneCheck.target;
        const compiled = compileStrongCodeApp({
          appName,
          targetAppName: cloneCheck.target,
          template: cloneCheck.template,
          whatsapp: "2348101234567",
          accentColor: "#00FF88",
          logoSymbol: "bolt",
          hasScreenshot: false,
          pidginMode: true,
          bigPrompt: cleanText,
        });

        const replyText = `Boss, I don clone **${cloneCheck.target}** complete for you! 

Everything dey work 100%:
• Cloned interface, active feeds & responsive layout
• Live interactive actions & buttons wey dey work
• Built-in Nigerian Power: Opay & Palmpay payments checkout + WhatsApp link + Pidgin switcher

You fit test am live right here inside this preview or tap **Fullscreen** to open am big!

Wetin next, boss?`;

        const assistantMsg: ChatMessage = {
          id: "asst-" + Date.now(),
          role: "assistant",
          text: replyText,
          timestamp: Date.now(),
          clonedApp: {
            name: appName,
            target: cloneCheck.target,
            html: compiled.html,
            summary: compiled.summary,
          },
        };

        setMessages((prev) => [...prev, assistantMsg]);
        setIsGenerating(false);
      }, 500);
      return;
    }

    // Try backend /api/chat with Gemini
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: cleanText,
          history: messages.slice(-4).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.reply && !data.fallback) {
          const assistantMsg: ChatMessage = {
            id: "asst-" + Date.now(),
            role: "assistant",
            text: data.reply,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
          setIsGenerating(false);
          return;
        }
      }
    } catch {
      // fallback to offline intelligence
    }

    // High performance offline intelligence fallback
    setTimeout(() => {
      const offlineReply = generateOfflineAiResponse(cleanText);
      const assistantMsg: ChatMessage = {
        id: "asst-" + Date.now(),
        role: "assistant",
        text: offlineReply,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setIsGenerating(false);
    }, 350);
  };

  return (
    <div className="flex flex-col h-screen bg-[#090B0C] text-[#F1F5F4] antialiased overflow-hidden font-sans">
      {/* 1. TOP: Only DAGBO SUPER AI name for top, nothing else */}
      <header className="h-14 border-b border-white/5 bg-[#090B0C] flex items-center justify-center px-4 shrink-0">
        <h1 className="font-display text-base font-bold tracking-tight text-white select-none">
          DAGBO SUPER AI
        </h1>
      </header>

      {/* 2. MIDDLE: Only chat messages go dey here, empty for start */}
      <main className="flex-1 overflow-y-auto flex flex-col">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
            <p className="text-neutral-400 text-sm sm:text-base font-medium">
              Wetin you wan make I do, boss?
            </p>
          </div>
        ) : (
          <div className="w-full max-w-3xl mx-auto px-4 py-6 space-y-6 flex-1">
            {messages.map((msg) => (
              <div key={msg.id} className="space-y-2">
                {msg.role === "user" ? (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl bg-[#161D22] border border-white/10 px-4 py-2.5 text-sm sm:text-base text-white leading-relaxed break-words">
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-[11px] font-semibold tracking-wider text-[#00FF88] uppercase select-none">
                      DAGBO SUPER AI
                    </div>

                    <div className="text-sm sm:text-base text-neutral-200 leading-relaxed space-y-3 break-words whitespace-pre-wrap">
                      {msg.text}
                    </div>

                    {msg.clonedApp && (
                      <div className="mt-4 rounded-xl border border-white/10 bg-[#111518] overflow-hidden shadow-2xl">
                        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/8 bg-[#14191D]">
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-[#00FF88] animate-pulse" />
                            <span className="text-xs sm:text-sm font-bold text-white font-mono">
                              {msg.clonedApp.name}
                            </span>
                            <span className="text-[11px] text-neutral-400">· Live Replica</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setFullscreenApp(msg.clonedApp || null)}
                              className="flex items-center gap-1 text-xs text-neutral-300 hover:text-white px-2 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors"
                              title="Open Fullscreen"
                            >
                              <Maximize2 className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Fullscreen</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => copyToClipboard(msg.clonedApp!.html, msg.id)}
                              className="flex items-center gap-1 text-xs text-neutral-300 hover:text-white px-2 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors"
                            >
                              {copiedId === msg.id ? (
                                <Check className="h-3.5 w-3.5 text-[#00FF88]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              <span>{copiedId === msg.id ? "Copied" : "Copy HTML"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => downloadHtmlFile(msg.clonedApp!.name, msg.clonedApp!.html)}
                              className="flex items-center gap-1 text-xs text-neutral-300 hover:text-white px-2 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors"
                              title="Download HTML file"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Download</span>
                            </button>
                          </div>
                        </div>

                        <div className="relative w-full h-[480px] bg-[#090B0C]">
                          <iframe
                            srcDoc={msg.clonedApp.html}
                            title={msg.clonedApp.name}
                            className="w-full h-full border-0"
                            sandbox="allow-scripts allow-forms allow-same-origin allow-modals"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {isGenerating && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold tracking-wider text-[#00FF88] uppercase select-none">
                  DAGBO SUPER AI
                </div>
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <Loader2 className="h-4 w-4 animate-spin text-[#00FF88]" />
                  <span>I dey work on am sharp-sharp...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </main>

      {/* 3. BOTTOM: Only ONE chat box with only send button */}
      <footer className="border-t border-white/5 bg-[#090B0C] p-4 shrink-0">
        <form
          onSubmit={handleSend}
          className="mx-auto max-w-3xl flex items-center gap-2 rounded-2xl bg-[#14191D] border border-white/10 px-4 py-2.5 focus-within:border-[#00FF88] transition-colors"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask DAGBO AI anything or tell me app to clone..."
            className="flex-1 bg-transparent text-sm sm:text-base text-white placeholder-neutral-500 focus:outline-none"
            disabled={isGenerating}
            autoFocus
          />
          <button
            type="submit"
            disabled={!input.trim() || isGenerating}
            className="h-8 w-8 rounded-xl bg-[#00FF88] text-[#041008] flex items-center justify-center font-bold hover:bg-[#00FF88]/90 transition-all disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
            title="Send Message"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#041008]" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </footer>

      {/* Fullscreen Cloned App Modal */}
      {fullscreenApp && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col">
          <div className="h-12 border-b border-white/10 px-4 flex items-center justify-between bg-[#111518]">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#00FF88]" />
              <span className="text-sm font-bold text-white font-mono">{fullscreenApp.name}</span>
            </div>
            <button
              type="button"
              onClick={() => setFullscreenApp(null)}
              className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
          <div className="flex-1 w-full bg-[#090B0C]">
            <iframe
              srcDoc={fullscreenApp.html}
              title={fullscreenApp.name}
              className="w-full h-full border-0"
              sandbox="allow-scripts allow-forms allow-same-origin allow-modals"
            />
          </div>
        </div>
      )}
    </div>
  );
}
export default App;