/** Check a bill's own sums and repeats, say what each charge is, and draft the letter. */
import { ReceiptText } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyRow } from "../components/CopyRow";
import { DocumentInput } from "../components/DocumentInput";
import { Badge, Button, Card, Empty, PageHeader, Stat, Table, Warning } from "../components/ui";
import { msg, t } from "../i18n";
import { readBill, refusalsIn } from "../lib/explain/bill";
import { decimal, numbers, whole } from "../lib/format";
import { letter } from "../lib/letter";
import { useDocument } from "../lib/useDocument";

export const EXAMPLE = msg("Room and board,2,150.00,300.00\nComplete blood count,1,25.00,25.00\nComplete blood count,1,25.00,25.00\nChest X-ray,1,60.00,70.00\nMiscellaneous,1,15.00,15.00\nTotal,,,385.00\nClaim denied: prior authorization was not obtained.");

export default function Bill() {
  const { input, setInput, asked, ask } = useDocument();
  const [edited, setEdited] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const bill = useMemo(() => (asked.trim() ? readBill(asked) : null), [asked]);
  const refusals = useMemo(() => refusalsIn(asked), [asked]);
  const draft = edited ?? (bill ? letter(bill, refusals, help) : "");

  return (
    <>
      <PageHeader title={t("Check a bill")} subtitle={t("Find repeated charges and wrong sums, understand each item, and get a letter to send. Worked out on this device.")} />
      <div className="space-y-4">
        <Card>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              setEdited(null);
              ask();
            }}
          >
            <DocumentInput label={t("Your bill, or the refusal letter")} value={input} onChange={setInput} example={t(EXAMPLE)} placeholder={t("One charge on each line, ending with its amount")} />
            <Button type="submit" variant="primary" disabled={!input.trim()}>
              <ReceiptText aria-hidden className="size-4" /> {t("Check the bill")}
            </Button>
          </form>
        </Card>

        <div aria-live="polite" className="space-y-4">
          {bill && !bill.lines.length && !refusals.length && (
            <Empty title={t("No charges were found")}>
              <p>{t("Put each charge on its own line, ending with its amount.")}</p>
            </Empty>
          )}
          {refusals.map((r) => (
            <Card key={r.id} title={t("Why it was refused: {reason}", { reason: t(r.title) })}>
              <p className="text-sm">{t(r.meaning)}</p>
              <h3 className="mt-2 text-sm font-semibold">{t("What to do")}</h3>
              <p className="text-sm">{t(r.steps)}</p>
            </Card>
          ))}
          {bill && bill.lines.length > 0 && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat label={t("Lines read")} value={whole(bill.lines.length)} />
                <Stat label={t("The lines add up to")} value={decimal(bill.sum)} />
                <Stat label={t("The bill's total")} value={bill.total === undefined ? "—" : decimal(bill.total)} />
              </div>
              <Card title={t("Things to question")}>
                {bill.problems.length ? (
                  <ul className="space-y-2">
                    {bill.problems.map((p) => (
                      <li key={t(p.message, numbers(p.values))}>
                        <Warning>{t(p.message, numbers(p.values))}</Warning>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm">
                    <Badge tone="ok">{t("No mistakes in the arithmetic")}</Badge> {t("This does not check whether the prices are fair.")}
                  </p>
                )}
              </Card>
              <Card title={t("Each charge")}>
                <Table caption={t("Each charge")} head={[t("Item"), t("Quantity"), t("Price each"), t("Amount"), t("What it usually means")]}>
                  {bill.lines.map((line, i) => (
                    <tr key={i}>
                      <td dir="auto">{line.text}</td>
                      <td>{line.quantity === undefined ? "—" : whole(line.quantity)}</td>
                      <td>{line.unit === undefined ? "—" : decimal(line.unit)}</td>
                      <td>{decimal(line.amount)}</td>
                      <td className="min-w-48">{line.explanation ? t(line.explanation) : t("Ask what this is.")}</td>
                    </tr>
                  ))}
                </Table>
              </Card>
            </>
          )}
          {bill && (bill.lines.length > 0 || refusals.length > 0) && (
            <Card title={t("Your letter")} hint={t("Edit it before you send it.")}>
              <div className="space-y-3">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={help}
                    onChange={(event) => {
                      setHelp(event.target.checked);
                      setEdited(null); // the letter is written again with or without the request
                    }}
                  />
                  {t("Ask about help with paying")}
                </label>
                <textarea
                  aria-label={t("Your letter")}
                  dir="auto"
                  rows={14}
                  value={draft}
                  onChange={(event) => setEdited(event.target.value)}
                  className="w-full rounded-lg border border-line bg-surface p-3 text-base leading-relaxed sm:text-sm"
                />
                <CopyRow text={draft} filename="letter.txt" />
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
