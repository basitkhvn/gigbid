"use client";
import { actionTone, Badge, Card } from "./ui";

/** The reasoning saved in a bid run's state: decision, risk assessment, requirement fit and price. */
export default function WhyDecision({ data }: { data: any }) {
  const risk = data?.risk_report, fit = data?.fit_report, d = data?.decision, price = data?.price_quote;
  if (!risk && !fit) return null;
  const heading = "mb-1 text-xs font-semibold uppercase text-zinc-500";
  return (
    <Card title="Why this decision">
      <div data-testid="why-decision" className="space-y-4 text-sm">
        {d && <div className="flex flex-wrap items-center gap-2"><Badge tone={actionTone(d.action)}>{d.action}</Badge><span>{d.reasons.join(" · ")}</span></div>}
        <div className="grid gap-4 md:grid-cols-2">
          {risk && <div>
            <h3 className={heading}>Risk</h3>
            <div className="mb-1 flex flex-wrap items-center gap-1">
              <Badge tone={risk.flags.length ? "red" : "zinc"}>score {risk.score}</Badge>
              {risk.flags.length ? risk.flags.map((f: string) => <Badge key={f} tone="red">{f}</Badge>) : <Badge tone="green">no flags</Badge>}
              <Badge>client quality {risk.client_quality}</Badge>
              {risk.injection_detected && <Badge tone="red">injected instruction detected</Badge>}
            </div>
            <p>{risk.explanation}</p>
          </div>}
          {fit && <div>
            <h3 className={heading}>Portfolio fit {fit.score}</h3>
            <ul className="space-y-1">{fit.matches.map((m: any) => (
              <li key={m.requirement} className="flex flex-wrap items-center gap-2">
                <Badge tone={m.supported ? "green" : "red"}>{m.supported ? "evidence" : "no evidence"}</Badge><span>{m.requirement}</span>
                <span className="text-xs text-zinc-500">relevance {m.best_score.toFixed(1)}{m.supported && m.evidence_ids.length ? ` · ${m.evidence_ids.join(", ")}` : ""}</span>
              </li>))}</ul>
          </div>}
        </div>
        {price && <div><h3 className={heading}>Price ${price.bid}</h3><p>{price.rationale}</p></div>}
      </div>
    </Card>
  );
}
