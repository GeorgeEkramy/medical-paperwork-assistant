import { t } from "../i18n";
import type { Changes } from "../lib/explain/compare";
import type { Medicine } from "../lib/explain/medicines";
import { instructions, nameOf } from "../lib/wording";
import { Badge, Card, Warning } from "./ui";

const said = (m: Medicine) => [m.strength, instructions(m)].filter(Boolean).join(" · ");

export function WhatChanged({ changes: { started, stopped, changed, renamed } }: { changes: Changes }) {
  const rows = [
    ...stopped.map((m) => ({ m, tone: "warn" as const, label: t("Not on the new list: ask whether to stop it"), detail: "" })),
    ...changed.map(({ was, now }) => ({ m: now, tone: "warn" as const, label: t("Changed"), detail: t("Before: {was}. Now: {now}.", { was: said(was), now: said(now) }) })),
    ...started.map((m) => ({ m, tone: "ok" as const, label: t("New"), detail: said(m) })),
  ];
  return (
    <Card title={t("What changed in your medicines")}>
      <div className="space-y-2">
        {renamed.map(({ was, now }) => (
          <Warning key={now.line}>{t("{old} and {new} are the same medicine. Do not take both.", { old: was.name, new: now.name })}</Warning>
        ))}
        {!rows.length && <p className="text-sm">{t("No differences were found. Check both lists yourself as well.")}</p>}
        <ul className="space-y-2 text-sm">
          {rows.map(({ m, tone, label, detail }) => (
            <li key={`${label} ${m.line}`} className="rounded-lg border border-line p-3">
              <bdi className="font-semibold wrap-anywhere">{nameOf(m)}</bdi> <Badge tone={tone}>{label}</Badge>
              {detail && <p className="mt-1">{detail}</p>}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
