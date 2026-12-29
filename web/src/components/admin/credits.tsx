"use client";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Field, Input } from "@/components/ui/field";
import { CREDIT_ACTIONS, CREDIT_COST_USD, CREDIT_LABELS, dearestCredit, providerCost, worstCaseProfit } from "@/lib/ai-pricing";
import type { Settings } from "@/lib/config-schema";
import { cn } from "@/lib/utils/cn";
import { Panel } from "./shared";

const usd = (n: number, d = 2) => `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(d)}`;

/** What AI costs, what customers pay in credits, and whether that still makes money. Updates while you type. */
export function CreditsPanel({ draft, set, poolUsed }: { draft: Settings; set: (fn: (s: Settings) => void) => void; poolUsed?: number }) {
  const worst = Math.max(CREDIT_COST_USD, dearestCredit(draft.ai.credits, draft.ai));
  const rows = (["plus", "pro"] as const).map((id) => ({ name: draft.plans[id].name, credits: draft.plans[id].creditsPerMonth, ...worstCaseProfit(draft.plans[id], worst) }));
  const loss = rows.some((r) => r.monthly <= 0 || r.yearly <= 0);
  const pool = draft.limits.freePoolPerDay;
  return (
    <Panel title="AI costs and profit" description="What each AI action costs you and what the customer pays in credits. Costs are the most an action normally takes, in US dollars.">
      <div className="grid gap-6" data-testid="admin-credits">
        <div role="status" className={cn("flex items-start gap-3 rounded-[18px] p-4 text-sm leading-5 text-ink", loss ? "bg-warning/12" : "bg-success/12")}>
          {loss ? <TriangleAlert className="h-5 w-5 shrink-0 text-warning" /> : <CircleCheck className="h-5 w-5 shrink-0 text-success" />}
          <p>{loss ? "Someone who uses every credit could cost you money. Raise the credits of the actions marked below, give fewer credits in the plan, or raise the price." : "You make a profit on every plan, even from a customer who uses every credit."}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="tabular w-full min-w-[30rem] text-start text-sm">
            <thead className="text-ink-2">
              <tr className="border-b border-line [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>Plan</th>
                <th>AI cost if all credits are used</th>
                <th>Your profit, paid monthly</th>
                <th>Your profit, paid yearly</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name} className="border-b border-line text-ink [&>td]:py-2.5">
                  <td className="font-medium">{r.name}</td>
                  <td>{usd(r.credits * worst)}</td>
                  <td className={cn(r.monthly <= 0 && "text-danger")}>{usd(r.monthly)} a month</td>
                  <td className={cn(r.yearly <= 0 && "text-danger")}>{usd(r.yearly)} a month</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="-mt-3 text-[13px] leading-5 text-ink-2">After the dearest payment fee (15% in the app stores, or 2.9% + $0.30 by card), before tax and hosting. Most customers use fewer credits, so you keep more.</p>
        <Field label="Free AI for everyone together, credits a day" htmlFor="pool" hint={`The most free users can cost you is ${usd(pool * worst)} a day${poolUsed === undefined ? "" : `. Used today: ${poolUsed}`}. When it runs out, free AI pauses until midnight UTC. Paying customers are not affected.`}>
          <Input id="pool" type="number" min={0} value={pool} onChange={(e) => set((s) => void (s.limits.freePoolPerDay = Math.max(0, Math.round(Number(e.target.value)))))} />
        </Field>
        <ul className="divide-y divide-line">
          {CREDIT_ACTIONS.map((a) => {
            const cost = providerCost(a, draft.ai);
            const bad = cost / draft.ai.credits[a] > CREDIT_COST_USD * 1.02;
            return (
              <li key={a} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <label htmlFor={`cr-${a}`} className="min-w-0 flex-1 basis-56">
                  <span className="block text-sm font-medium text-ink">{CREDIT_LABELS[a].label}</span>
                  <span className="block text-[13px] leading-5 text-ink-2">{CREDIT_LABELS[a].hint}</span>
                </label>
                <span className={cn("tabular w-40 text-[13px]", bad ? "text-danger" : "text-ink-2")}>
                  Costs you {usd(cost, 4)}
                  {bad && <span className="block">Needs {Math.ceil(cost / CREDIT_COST_USD)} credits</span>}
                </span>
                <span className="flex w-32 items-center gap-2 text-[13px] text-ink-2">
                  <Input id={`cr-${a}`} type="number" min={1} value={draft.ai.credits[a]} onChange={(e) => set((s) => void (s.ai.credits[a] = Math.max(1, Math.round(Number(e.target.value)))))} />
                  credits
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}
