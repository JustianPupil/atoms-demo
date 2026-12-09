"use client";

import { ROLES, ROLE_ORDER, type Role } from "./Team";

export default function TeamPanel({ active }: { active: Role | null }) {
  return (
    <div className="flex items-center gap-1 border-b border-zinc-800 bg-zinc-900/60 px-3 py-2">
      <span className="mr-1 text-[10px] uppercase tracking-wide text-zinc-600">AI 团队</span>
      {ROLE_ORDER.map((r) => {
        const info = ROLES[r];
        const isActive = active === r;
        return (
          <div
            key={r}
            className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs transition ${
              isActive ? "bg-zinc-800 " + info.color : "text-zinc-600"
            }`}
            title={`${info.name} · ${info.title}`}
          >
            <span className={isActive ? "animate-pulse" : ""}>{info.emoji}</span>
            <span className="hidden sm:inline">{info.name}</span>
            {isActive && (
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
            )}
          </div>
        );
      })}
    </div>
  );
}