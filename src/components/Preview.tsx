"use client";

import { useEffect, useRef, useState } from "react";

export type PreviewHandle = {
  srcDoc: string;
  key: number;
};

export default function Preview({ srcDoc }: { srcDoc: string }) {
  const [showCode, setShowCode] = useState(false);
  const [empty, setEmpty] = useState(!srcDoc);

  useEffect(() => {
    setEmpty(!srcDoc);
  }, [srcDoc]);

  if (empty) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-zinc-500">
        <div className="text-5xl">✨</div>
        <p className="text-sm">描述你想要的网页应用，Agent 会实时生成并在这里运行</p>
        <p className="text-xs text-zinc-600">例如：做一个赛博朋克风格的番茄钟</p>
      </div>
    );
  }

  return (
    <div className="relative flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3 py-1.5">
        <span className="text-xs text-zinc-400">实时预览</span>
        <button
          onClick={() => setShowCode((s) => !s)}
          className="rounded px-2 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
        >
          {showCode ? "查看应用" : "查看代码"}
        </button>
      </div>
      {showCode ? (
        <pre className="flex-1 overflow-auto bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-300">
          <code>{srcDoc}</code>
        </pre>
      ) : (
        <iframe
          key={srcDoc.length}
          title="preview"
          sandbox="allow-scripts allow-modals"
          srcDoc={srcDoc}
          className="h-full w-full flex-1 border-0 bg-white"
        />
      )}
    </div>
  );
}