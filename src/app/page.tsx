"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Preview from "@/components/Preview";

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
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingCode]);

  const submit = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", text }]);
    setStreamingCode("");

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
      let acc = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });

        // Live-extract the <app>...</app> block as it streams in.
        const start = acc.indexOf("<app>");
        if (start !== -1) {
          const inner = acc.slice(start + 5);
          const end = inner.indexOf("</app>");
          setStreamingCode(end === -1 ? inner : inner.slice(0, end));
        }
      }

      // Final pass: commit the complete app if present, else keep any text.
      const start = acc.indexOf("<app>");
      if (start !== -1) {
        const inner = acc.slice(start + 5);
        const end = inner.indexOf("</app>");
        const html = end === -1 ? inner : inner.slice(0, end);
        if (html.trim()) setSrcDoc(html);
      }
      // Assistant message = text before the <app> marker (the narration).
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
      abortRef.current = null;
    }
  }, [input, busy, messages]);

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

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && !busy && (
            <div className="mt-8 space-y-2 text-center text-zinc-500">
              <p className="text-sm">开始描述你想要的网页应用</p>
              <div className="mt-4 flex flex-col gap-2">
                {[
                  "做一个赛博朋克风格的番茄钟",
                  "生成一个 2048 小游戏",
                  "做一个 Markdown 实时预览编辑器",
                ].map((s) => (
                  <button
                    key={s}
                    onClick={() => setInput(s)}
                    className="rounded-lg border border-zinc-800 px-3 py-2 text-left text-xs text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              {m.role === "user" ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-zinc-800 px-3 py-2 text-sm">
                  {m.text}
                </div>
              ) : (
                <div className="text-sm text-zinc-300">{m.text}</div>
              )}
            </div>
          ))}

          {busy && streamingCode && (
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
          {busy && !streamingCode && (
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
      <div className="w-1/2">
        <Preview srcDoc={srcDoc || streamingCode} />
      </div>
    </div>
  );
}