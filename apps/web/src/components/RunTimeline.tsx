"use client";
import { useEffect, useState } from "react";

const ICON: Record<string, string> = { __end__: "■", __error__: "!", __resume__: "▶", __replay__: "↻" };
const LABEL: Record<string, string> = { __end__: "stopped", __error__: "error", __resume__: "decision", __replay__: "replay" };

/** Turns the event log into timeline rows. `__task__` marks a node starting; it stays "active" until its result arrives. */
export function buildTimeline(events: any[], running: boolean) {
  const rows: any[] = [];
  let active: { node: string; ts?: number }[] = [];
  for (const e of events) {
    if (e.node === "__task__") { active = [...active.filter((a) => a.node !== e.task), { node: e.task, ts: e.ts }]; continue; }
    if (e.node === "__interrupt__") continue;
    if (e.node.startsWith("__")) active = []; else active = active.filter((a) => a.node !== e.node);
    rows.push(e);
  }
  if (!running) active = [];
  return { rows: [...rows, ...active.map((a) => ({ ...a, active: true }))], active };
}

function Elapsed({ since }: { since?: number }) {
  const [start] = useState(() => Date.now() / 1000);
  const [now, setNow] = useState(start);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() / 1000), 500); return () => clearInterval(t); }, []);
  return <>{Math.max(0, Math.round(now - Math.min(since ?? start, start)))}s</>;
}

export default function RunTimeline({ rows }: { rows: any[] }) {
  if (!rows.length) return <p className="text-sm text-zinc-500">Waiting for the first node…</p>;
  return (
    <ol aria-label="Run timeline" className="space-y-1">
      {rows.map((e, i) => e.active ? (
        <li key={`active-${e.node}`} className="flex items-center gap-2 rounded-md bg-amber-50 py-1 text-sm dark:bg-amber-950" data-testid="timeline-active">
          <span className="flex w-5 justify-center"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" aria-hidden="true" /></span>
          <span className="w-36 shrink-0 font-mono text-xs font-semibold">{e.node}</span>
          <span className="text-amber-800 dark:text-amber-200">running… <Elapsed since={e.ts} /></span>
        </li>
      ) : (
        <li key={i} className="flex gap-2 text-sm" data-testid="timeline-node">
          <span className="w-5 text-center text-indigo-600">{ICON[e.node] ?? "●"}</span>
          <span className="w-36 shrink-0 font-mono text-xs">{LABEL[e.node] ?? e.node}</span>
          <span className="text-zinc-600 dark:text-zinc-400">{e.summary || e.status || e.action || (e.keys ? e.keys.join(", ") : "") || e.error || ""}</span>
        </li>
      ))}
    </ol>
  );
}
