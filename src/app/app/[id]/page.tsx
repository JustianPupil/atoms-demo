"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

export default function SharedApp() {
  const params = useParams<{ id: string }>();
  const [html, setHtml] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!params?.id) return;
    fetch(`/atoms-demo/api/app/${params.id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setHtml(d.html);
        setTitle(d.title || "分享的应用");
      })
      .catch(() => setError(true));
  }, [params?.id]);

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        <div className="text-center">
          <div className="text-4xl">🔍</div>
          <p className="mt-2 text-sm">应用不存在或已被删除</p>
        </div>
      </div>
    );
  }
  if (html === null) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 text-zinc-500">
        加载中…
      </div>
    );
  }

  return (
    <div className="h-screen w-screen">
      <iframe
        title={title}
        sandbox="allow-scripts allow-modals allow-same-origin"
        srcDoc={html}
        ref={(el) => {
          // Route keyboard events into the iframe: click/focus moves focus
          // there so keydown-driven apps (games) respond; also refocus on load.
          if (!el) return;
          const focusIn = () => setTimeout(() => el.contentWindow?.focus(), 0);
          el.addEventListener("mousedown", focusIn);
          el.addEventListener("load", focusIn);
        }}
        className="h-full w-full border-0 bg-white"
      />
    </div>
  );
}