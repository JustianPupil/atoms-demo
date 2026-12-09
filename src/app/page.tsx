"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Preview from "@/components/Preview";
import TeamPanel from "@/components/TeamPanel";
import { parseRoles, activeRole, stripMarkers, ROLES, type Role } from "@/components/Team";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
};

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [srcDoc, setSrcDoc] = useState("");
  const [streamingCode, setStreamingCode] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [streamingReasoning, setStreamingReasoning] = useState("");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [active, setActive] = useState<Role | null>(null);
  const [samples, setSamples] = useState<{ id: string; title: string; html: string }[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingCode]);

  // Load showcase samples (apps saved with a non-empty title) once on mount,
  // including their HTML so each card can render a live mini-preview.
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/atoms-demo/api/apps?limit=6");
        if (!res.ok) return;
        const d = await res.json();
        const titled = (d.apps as { id: string; title: string }[])
          .filter((a) => a.title)
          .slice(0, 6);
        const withHtml = await Promise.all(
          titled.map(async (a) => {
            try {
              const r = await fetch(`/atoms-demo/api/app/${a.id}`);
              const j = await r.json();
              return { ...a, html: j.html as string };
            } catch {
              return { ...a, html: "" };
            }
          })
        );
        setSamples(withHtml);
      } catch {
        // showcase is best-effort
      }
    })();
  }, []);

  // When the tab is closed/hidden mid-generation, tell the backend to cancel
  // so the LLM server stops instead of finishing a doomed run.
  // sendBeacon survives page unload (unlike fetch, which gets aborted).
  useEffect(() => {
    const cancel = () => {
      if (abortRef.current) {
        // Also abort the local fetch so the stream stops on this side.
        abortRef.current.abort();
        navigator.sendBeacon("/atoms-demo/api/cancel");
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") cancel();
    };
    window.addEventListener("pagehide", cancel);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", cancel);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const submit = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", text }]);
    setStreamingCode("");
    setStreamingText("");
    setStreamingReasoning("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/atoms-demo/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, { role: "user", text }].map((m) => ({
            role: m.role,
            parts: [{ type: "text", text: m.text }],
          })),
        }),
        signal: controller.signal,
      });
      if (!res.body) throw new Error("no body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";        // accumulated content (narration + <app> block)
      let buf = "";        // SSE line buffer

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });

        // Parse SSE "data:" lines; each is a JSON {type, text} event.
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload) continue;
          try {
            const ev = JSON.parse(payload) as { type: string; text: string };
            if (ev.type === "reasoning") {
              setStreamingReasoning((r) => r + ev.text);
            } else if (ev.type === "content") {
              acc += ev.text;
              setActive(activeRole(acc));
              // Live-extract narration (before <app>) and the app block.
              const start = acc.indexOf("<app>");
              if (start === -1) {
                setStreamingText(acc);
              } else {
                const inner = acc.slice(start + 5);
                const end = inner.indexOf("</app>");
                setStreamingText(acc.slice(0, start).trim());
                setStreamingCode(end === -1 ? inner : inner.slice(0, end));
              }
            }
          } catch {
            // ignore malformed event
          }
        }
      }

      // Final pass: commit the complete app if present, else keep any text.
      const start = acc.indexOf("<app>");
      if (start !== -1) {
        const inner = acc.slice(start + 5);
        const end = inner.indexOf("</app>");
        const html = end === -1 ? inner : inner.slice(0, end);
        if (html.trim()) {
          setSrcDoc(html);
          // Persist the generated app and surface a shareable link.
          saveAndShare(html);
        }
      }
      const narration = start === -1 ? acc : acc.slice(0, start);
      setMessages((m) => [...m, { role: "assistant", text: narration.trim() }]);
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setMessages((m) => [
          ...m,
          { role: "assistant", text: "⚠️ 生成失败，请重试。" },
        ]);
      }
    } finally {
      setBusy(false);
      setStreamingCode("");
      setStreamingText("");
      setStreamingReasoning("");
      setActive(null);
      abortRef.current = null;
    }
  }, [input, busy, messages]);

  // Load a saved sample app into the right-side preview.
  const openSample = async (id: string) => {
    try {
      const res = await fetch(`/atoms-demo/api/app/${id}`);
      if (!res.ok) return;
      const d = await res.json();
      setSrcDoc(d.html);
      setShareUrl(`${window.location.origin}/atoms-demo/app/${id}`);
    } catch {
      // best-effort
    }
  };

  // navigator.clipboard requires a secure context (HTTPS/localhost). On plain
  // HTTP it's undefined, so fall back to a temporary textarea + execCommand.
  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement("textarea");
        ta.value = shareUrl;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // last resort: select the input so the user can copy manually
      const el = document.querySelector<HTMLInputElement>("input[readOnly]");
      el?.select();
    }
  };

  const saveAndShare = async (html: string) => {
    try {
      const res = await fetch("/atoms-demo/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html, title: "" }),
      });
      if (res.ok) {
        const d = await res.json();
        // Absolute URL so the share link works when copied elsewhere.
        setShareUrl(`${window.location.origin}${d.url}`);
      }
    } catch {
      // Saving is best-effort; don't break generation if it fails.
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100">
      {/* Left: chat */}
      <div className="flex w-1/2 flex-col border-r border-zinc-800">
        <header className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <h1 className="text-sm font-semibold">
            Atoms Demo <span className="text-zinc-500">· AI 建站器</span>
          </h1>
          {busy && (
            <button
              onClick={() => abortRef.current?.abort()}
              className="rounded px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
            >
              停止
            </button>
          )}
        </header>

        <TeamPanel active={busy ? active : null} />

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && !busy && (
            <div className="mt-4">
              {/* Hero */}
              <div className="rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900 to-zinc-950 px-4 py-6 text-center">
                <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-[11px] text-zinc-400">
                  <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  AI 团队实时生成 · 本地大模型驱动
                </div>
                <h2 className="text-xl font-semibold text-zinc-100">
                  把想法变成<span className="bg-gradient-to-r from-sky-400 to-emerald-400 bg-clip-text text-transparent">能用的应用</span>
                </h2>
                <p className="mt-1.5 text-xs text-zinc-500">
                  描述你想要的网页应用，Emma / Bob / Alex / Mike 会协作完成需求、架构、编码与交付
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {["做一个赛博朋克风格的番茄钟", "生成一个 2048 小游戏", "做一个 Markdown 实时预览编辑器"].map((s) => (
                    <button
                      key={s}
                      onClick={() => setInput(s)}
                      className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-500 hover:text-zinc-200"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Showcase: live mini-preview cards */}
              {samples.length > 0 && (
                <div className="mt-5">
                  <p className="mb-2 text-[11px] uppercase tracking-wide text-zinc-600">
                    示例作品 · 点击运行
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {samples.map((s) => (
                      <SampleCard key={s.id} title={s.title} html={s.html} onOpen={() => openSample(s.id)} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              {m.role === "user" ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-zinc-800 px-3 py-2 text-sm">
                  {m.text}
                </div>
              ) : (
                <AssistantBubbles text={m.text} />
              )}
            </div>
          ))}

          {busy && (streamingReasoning || streamingText || streamingCode) && (
            <div className="space-y-2">
              {streamingReasoning && (
                <details open className="rounded-lg border border-zinc-800 bg-zinc-900/40 px-3 py-2">
                  <summary className="cursor-pointer select-none text-xs text-zinc-500">
                    <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-sky-400/70" />{" "}
                    思考中…
                  </summary>
                  <ReasoningBody text={streamingReasoning} />
                </details>
              )}
              {streamingText && (
                <AssistantBubbles text={streamingText} />
              )}
              {streamingCode && (
                <div className="rounded-lg border border-amber-900/50 bg-amber-950/20 px-3 py-2">
                  <div className="mb-1 flex items-center gap-2 text-xs text-amber-400/80">
                    <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                    正在生成代码…
                  </div>
                  <pre className="max-h-32 overflow-hidden text-[10px] leading-tight text-zinc-500">
                    <code>{streamingCode.slice(-800)}</code>
                  </pre>
                </div>
              )}
            </div>
          )}
          {busy && !streamingReasoning && !streamingText && !streamingCode && (
            <div className="text-xs text-zinc-600">思考中…</div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-zinc-800 p-3">
          <div className="flex gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="描述你想要的网页应用…（Enter 发送）"
              rows={2}
              className="flex-1 resize-none rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-zinc-600"
            />
            <button
              onClick={submit}
              disabled={busy || !input.trim()}
              className="self-end rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 disabled:opacity-40"
            >
              {busy ? "生成中" : "发送"}
            </button>
          </div>
        </div>
      </div>

      {/* Right: preview */}
      <div className="flex w-1/2 flex-col">
        {shareUrl && (
          <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900 px-3 py-1.5">
            <span className="text-xs text-emerald-400">✓ 已保存</span>
            <input
              readOnly
              value={shareUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="flex-1 rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-xs text-zinc-400 outline-none"
            />
            <button
              onClick={copyShareUrl}
              className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300 hover:bg-zinc-700"
            >
              {copied ? "✓ 已复制" : "复制链接"}
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <Preview srcDoc={srcDoc || streamingCode} />
        </div>
      </div>
    </div>
  );
}

// A showcase card: the app runs live inside a small sandboxed iframe
// (scaled down via CSS transform), click to open it in the main preview.
function SampleCard({ title, html, onOpen }: { title: string; html: string; onOpen: () => void }) {
  if (!html) {
    return (
      <button
        onClick={onOpen}
        className="flex h-36 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-xs text-zinc-500 hover:border-zinc-600"
      >
        {title}
      </button>
    );
  }
  return (
    <button
      onClick={onOpen}
      className="group relative h-36 overflow-hidden rounded-xl border border-zinc-800 bg-white text-left transition hover:border-zinc-500 hover:shadow-lg hover:shadow-zinc-900/50"
    >
      {/* Live mini preview: render at 2x size, scale to fit the card. */}
      <iframe
        title={title}
        sandbox="allow-scripts"
        srcDoc={html}
        scrolling="no"
        className="pointer-events-none absolute left-0 top-0 h-[200%] w-[200%] origin-top-left border-0"
        style={{ transform: "scale(0.5)" }}
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-1.5 pt-6">
        <span className="text-xs font-medium text-zinc-100">{title}</span>
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] text-zinc-200 opacity-0 backdrop-blur transition group-hover:opacity-100">
          运行 →
        </span>
      </div>
    </button>
  );
}

function ReasoningBody({ text }: { text: string }) {
  const ref = useRef<HTMLPreElement>(null);
  // Keep the newest reasoning text in view as it streams in.
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);
  return (
    <pre
      ref={ref}
      className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-zinc-500"
    >
      {text}
      <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-zinc-500 align-middle" />
    </pre>
  );
}

// Render an assistant message split by role markers, each segment prefixed
// with the speaking team member's avatar + name.
function AssistantBubbles({ text }: { text: string }) {
  const segments = parseRoles(text);
  if (segments.length === 0) {
    return <div className="text-sm text-zinc-300">{stripMarkers(text)}</div>;
  }
  return (
    <div className="space-y-2">
      {segments.map((seg, i) => {
        const info = seg.role ? ROLES[seg.role] : null;
        const body = stripMarkers(seg.text);
        if (!body) return null;
        return (
          <div key={i} className="flex gap-2">
            {info && (
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-sm">
                {info.emoji}
              </div>
            )}
            <div className="min-w-0">
              {info && (
                <div className={`text-[11px] font-medium ${info.color}`}>
                  {info.name} · {info.title}
                </div>
              )}
              <div className="text-sm text-zinc-300">{body}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}