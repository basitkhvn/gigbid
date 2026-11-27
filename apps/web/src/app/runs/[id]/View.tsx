"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, streamRun } from "@/lib/client";
import { useApi, useAuthGuard, usePoll, useRouteId } from "@/lib/hooks";
import RunTimeline, { buildTimeline } from "@/components/RunTimeline";
import WhyDecision from "@/components/WhyDecision";
import { Badge, btnGhost, btnPrimary, Card, ErrorState, Loading, Page } from "@/components/ui";

export default function RunView() {
  const ready = useAuthGuard(); const id = useRouteId();
  const [events, setEvents] = useState<any[]>([]); const [status, setStatus] = useState("running");
  const run = useApi<any>(ready ? `/runs/${encodeURIComponent(id)}` : null);
  const [attempt, setAttempt] = useState(0); // bumping this reconnects the live stream
  const trace = useApi<any>(ready ? `/runs/${encodeURIComponent(id)}/trace` : null, [status, events.length]);
  const hist = useApi<any[]>(ready ? `/runs/${encodeURIComponent(id)}/history` : null, [status, events.length]);
  const why = useApi<any>(ready && run.data?.run?.kind === "bid" ? `/proposals/${encodeURIComponent(id)}` : null, [status, events.length]);
  useEffect(() => {
    if (!ready) return;
    const ac = new AbortController(); let stopped = false;
    setEvents([]);
    const onEvent = (e: any) => {
      if (stopped) return;
      setEvents((x) => [...x, e]);
      if (e.node === "__end__") setStatus(e.status ?? "done");
      else if (e.node === "__error__") setStatus("needs_attention");
      else setStatus("running");
    };
    const poll = async () => { // fallback when the stream cannot be used or drops
      while (!stopped) { try { const r = await api(`/runs/${encodeURIComponent(id)}`); if (stopped) break; setEvents(r.events.map((x: any) => ({ node: x.node, ts: x.ts, ...x.data }))); setStatus(r.run.status); if (r.run.status !== "running" && r.run.status !== "queued") break; } catch { /* */ } await new Promise((r) => setTimeout(r, 1500)); }
    };
    streamRun(id, onEvent, ac.signal).then(async () => {
      const r = await api(`/runs/${encodeURIComponent(id)}`);
      if (!stopped && (r.run.status === "running" || r.run.status === "queued")) await poll();
      else if (!stopped) setStatus(r.run.status);
    }).catch(poll);
    return () => { stopped = true; ac.abort(); };
  }, [id, ready, attempt]);
  // pick up work started elsewhere (e.g. approved in the studio in another tab) without a page refresh
  usePoll(async () => {
    if (!ready || status === "running") return;
    try { const r = await api(`/runs/${encodeURIComponent(id)}`); if (r.events.length > events.length) { setStatus("running"); setAttempt((a) => a + 1); } } catch { /* api unreachable */ }
  }, 3000);
  if (!ready) return null;
  if (run.loading && !run.data) return <Loading />;
  if (run.error) return <ErrorState error={run.error} retry={run.reload} />;
  const r = run.data?.run;
  const replay = async (cp: string) => { await api(`/runs/${encodeURIComponent(id)}/replay/${cp}`, { body: {} }); setStatus("running"); setAttempt((a) => a + 1); };
  const running = status === "running" || status === "queued";
  const { rows, active } = buildTimeline(events, running);
  return (
    <Page title={`Agent run — ${r?.title ?? id}`} actions={r?.kind === "bid" ? <Link className={btnPrimary} href={`/studio/${encodeURIComponent(id)}`}>Open proposal studio</Link> : <Link className={btnGhost} href="/messages">Messages</Link>}>
      <div className="flex flex-wrap items-center gap-2"><Badge tone={running ? "amber" : "indigo"}>{status}</Badge>
        {running && <span role="status" data-testid="running-now" className="text-sm font-medium text-amber-700 dark:text-amber-300">{active.length ? `Running now: ${active.map((a) => a.node).join(", ")}` : "Starting…"}</span>}</div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Live node progress" className="md:col-span-2"><RunTimeline rows={rows} /></Card>
        <div className="space-y-4">
          <Card title="Trace">{trace.data ? <ul className="text-sm"><li>Trace id <code className="text-xs">{trace.data.summary.trace_id}</code></li><li>{trace.data.summary.spans} spans</li><li>tokens in/out {trace.data.summary.tokens_in}/{trace.data.summary.tokens_out}</li><li>cost ${trace.data.summary.usd}</li><li>latency {trace.data.summary.latency_s}s</li></ul> : <Loading />}</Card>
          <Card title="Checkpoint history (replay from any node)">
            <ul className="space-y-1 text-xs">{(hist.data ?? []).map((h) => <li key={h.checkpoint_id} className="flex items-center justify-between gap-2"><span>step {h.step} → {h.next.join(", ") || "end"}</span><button className={btnGhost} disabled={running} onClick={() => replay(h.checkpoint_id)}>Replay</button></li>)}</ul>
          </Card>
        </div>
      </div>
      <WhyDecision data={why.data} />
      <Card title="Tool & LLM spans"><div className="max-h-64 overflow-auto"><table className="w-full text-xs"><tbody>{(trace.data?.spans ?? []).map((s: any, i: number) => <tr key={i} className="border-t border-zinc-200 dark:border-zinc-700"><td className="py-0.5 pr-2">{s.kind}</td><td className="pr-2 font-mono">{s.name}</td><td>{s.latency_s}s</td></tr>)}</tbody></table></div></Card>
    </Page>
  );
}
