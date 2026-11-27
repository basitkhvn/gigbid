"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { useApi, useAuthGuard } from "@/lib/hooks";
import ApprovalPanel from "@/components/ApprovalPanel";
import { Badge, btnGhost, btnPrimary, Card, Empty, ErrorState, input, Loading, Page } from "@/components/ui";

export default function Messages() {
  const ready = useAuthGuard();
  const threads = useApi<any[]>(ready ? "/messages" : null);
  const pending = useApi<any[]>(ready ? "/approvals" : null);
  const [busy, setBusy] = useState(""); const [err, setErr] = useState("");
  if (!ready) return null;
  const suggest = async (pid: string) => {
    setBusy(pid); setErr("");
    try {
      const r = await api(`/messages/${pid}/suggest`, { body: {} });
      for (let i = 0; i < 40; i++) { const x = await api(`/runs/${encodeURIComponent(r.run_id)}`); if (x.run.status !== "running") break; await new Promise((s) => setTimeout(s, 500)); }
      await pending.reload(); await threads.reload();
    } catch (e: any) { setErr(`Could not draft a reply: ${e.message}`); } finally { setBusy(""); }
  };
  // The graph only sends through its approval step: start it, then approve with the freelancer's own text.
  // Clicking "Send my message" is the human approval; Compliance still filters the text.
  const sendOwn = async (pid: string, text: string) => {
    setBusy(pid); setErr("");
    const wait = async (rid: string) => {
      for (let i = 0; i < 120; i++) { const x = await api(`/runs/${encodeURIComponent(rid)}`); if (x.run.status !== "running") return x.run.status as string; await new Promise((s) => setTimeout(s, 500)); }
      return "running";
    };
    try {
      const r = await api(`/messages/${pid}/suggest`, { body: {} });
      const ready_ = await wait(r.run_id);
      if (ready_ !== "awaiting_approval") throw new Error(`the conversation run is ${ready_}`);
      await api(`/approvals/${encodeURIComponent(r.run_id)}`, { body: { action: "edit", text } });
      const end = await wait(r.run_id);
      if (end !== "sent") throw new Error(`the message was not sent (run is ${end}). Platform rules may have removed all of it.`);
      return true;
    } catch (e: any) { setErr(`Could not send your message: ${e.message}`); return false; }
    finally { await pending.reload(); await threads.reload(); setBusy(""); }
  };
  const msgPending = (pending.data ?? []).filter((p) => p.kind === "conv");
  return (
    <Page title="Messages">
      {err && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">{err}</p>}
      {threads.loading && !threads.data && <Loading />}
      {threads.error && <ErrorState error={threads.error} retry={threads.reload} />}
      {threads.data?.length === 0 && <Empty>No client replies yet. Approved proposals that get a reply appear here.</Empty>}
      <ul className="space-y-3">
        {threads.data?.map((t) => {
          const ap = msgPending.find((p) => p.payload.proposal_id === t.proposal_id);
          return (
            <li key={t.proposal_id}>
              <Card title={`Proposal ${t.proposal_id}`}>
                <ul className="space-y-2 text-sm">{t.messages.map((m: any, i: number) => <li key={i} className={m.from === "client" ? "flex" : "flex justify-end"}><span className={`max-w-[80%] rounded-2xl px-3 py-2 ${m.from === "client" ? "rounded-bl-sm bg-zinc-100 dark:bg-zinc-800" : "rounded-br-sm bg-indigo-600 text-white"}`}><b className="mr-1 text-xs uppercase opacity-70">{m.from}</b>{m.text}</span></li>)}</ul>
                {!ap && <Composer busy={busy === t.proposal_id} onSuggest={() => suggest(t.proposal_id)} onSend={(text) => sendOwn(t.proposal_id, text)} />}
                {ap && <Suggested ap={ap} onDone={() => { pending.reload(); setTimeout(threads.reload, 1000); }} />}
              </Card>
            </li>);
        })}
      </ul>
    </Page>
  );
}

function Composer({ busy, onSuggest, onSend }: { busy: boolean; onSuggest: () => void; onSend: (text: string) => Promise<boolean> }) {
  const [writing, setWriting] = useState(false); const [text, setText] = useState("");
  const send = async () => { if (await onSend(text.trim())) { setText(""); setWriting(false); } };
  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} onClick={onSuggest} disabled={busy}>{busy ? "Working…" : "Suggest reply"}</button>
        <button className={btnGhost} onClick={() => setWriting(!writing)} disabled={busy} aria-expanded={writing}>Write your own message</button>
      </div>
      {writing && (
        <div className="space-y-2" data-testid="composer">
          <textarea aria-label="Your message" className={input} rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your message to the client" />
          <button className={btnPrimary} onClick={send} disabled={busy || !text.trim()}>{busy ? "Sending…" : "Send my message"}</button>
          <p className="text-xs text-zinc-500">Sends when you click. Sentences that break platform rules (contact details, links, guarantees) are removed first.</p>
        </div>
      )}
    </div>
  );
}

function Suggested({ ap, onDone }: { ap: any; onDone: () => void }) {
  const [text, setText] = useState<string>(ap.payload.reply.reply);
  return (
    <div className="mt-3 space-y-2 rounded border border-indigo-300 p-3 dark:border-indigo-700" data-testid="suggested-reply">
      <p className="text-xs"><Badge tone={ap.payload.intent === "scam_signal" ? "red" : "indigo"}>{ap.payload.intent}</Badge> {ap.payload.risk_flags.map((f: string) => <Badge key={f} tone="red">{f}</Badge>)}</p>
      <textarea aria-label="Suggested reply" className="w-full rounded border p-2 text-sm dark:bg-zinc-900" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      {ap.payload.slots.length > 0 && <p className="text-xs">Interview slots offered: {ap.payload.slots.join(" · ")}</p>}
      <ApprovalPanel runId={ap.run_id} original={ap.payload.reply.reply} text={text} onDone={onDone} />
    </div>
  );
}
