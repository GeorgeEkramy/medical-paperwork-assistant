/** A prescription or discharge paper in plain words. Worked out in the browser; nothing is sent. */
import { BookOpen, CalendarPlus, Stethoscope } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { DocumentInput } from "../components/DocumentInput";
import { PrintButton } from "../components/PrintButton";
import { ReadAloud } from "../components/ReadAloud";
import { Schedule } from "../components/Schedule";
import { WhatChanged } from "../components/WhatChanged";
import { Button, Card, Empty, Field, PageHeader, Warning } from "../components/ui";
import { msg, t } from "../i18n";
import { saveFile } from "../lib/api";
import { compare, listed } from "../lib/explain/compare";
import { GROUPS } from "../lib/explain/drugs";
import { calendar, explain } from "../lib/explain/document";
import { questions } from "../lib/explain/questions";
import { dayOf, numbers } from "../lib/format";
import { useDocument } from "../lib/useDocument";
import { instructions, nameOf } from "../lib/wording";

export const EXAMPLE = msg("Diagnosis: pneumonia, HTN.\nAmoxicillin 500 mg 1 capsule three times a day for 7 days\nLisinopril 10 mg once daily in the morning\nParacetamol 1 g every 6 hours as needed\nBrufen 400 mg twice daily after food\nFollow up in 2 weeks.\nReturn if you have chest pain, shortness of breath or fever above 38.5.");

const today = () => new Date().toLocaleDateString("en-CA"); // yyyy-mm-dd, local

export default function Explain() {
  const { input, setInput, asked, ask } = useDocument();
  const [start, setStart] = useState(today);
  const answer = useRef<HTMLDivElement>(null);
  const [before, setBefore] = useState("");
  const [earlier, setEarlier] = useState("");
  const found = useMemo(() => (asked.trim() ? explain(asked) : null), [asked]);
  const changes = useMemo(() => (found && earlier.trim() ? compare(listed(earlier), found.medicines) : null), [earlier, found]);
  const from = start ? new Date(`${start}T00:00`) : new Date();
  const later = (days: number) => dayOf(new Date(from.getFullYear(), from.getMonth(), from.getDate() + days));
  const nothing = found && !found.medicines.length && !found.warnings.length && !found.appointments.length && !found.terms.length;

  const results = found && (
    <>
      {changes && <WhatChanged changes={changes} />}
      {found.concerns.length > 0 && (
        <Card title={t("Ask your pharmacist or doctor about these")}>
          <ul className="space-y-2">
            {found.concerns.map((c) => (
              <li key={t(c.message, c.values)}>
                <Warning>{t(c.message, numbers(c.values))}</Warning>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {found.warnings.length > 0 && (
        <Card title={t("Get medical help if")} hint={t("These lines are copied from your paper. In an emergency, call your local emergency number.")}>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {found.warnings.map((line) => (
              <li key={line} dir="auto">
                {line}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {found.medicines.length > 0 && (
        <>
          <Card title={t("Your day")}>
            <Schedule medicines={found.medicines} />
          </Card>
          <Card title={t("Your medicines")}>
            <ul className="grid gap-3 md:grid-cols-2">
              {found.medicines.map((m) => (
                <li key={m.line} className="rounded-lg border border-line p-3 text-sm">
                  <h3 className="font-semibold wrap-anywhere">
                    <bdi>{nameOf(m)}</bdi>
                  </h3>
                  {m.drugs.length ? (
                    m.drugs.map((d) => (
                      <p key={d.ingredient} className="mt-1">
                        {t(GROUPS[d.group])}
                      </p>
                    ))
                  ) : (
                    <p className="mt-1 text-ink-soft">{t("This medicine is not in our list. Ask your pharmacist what it is for.")}</p>
                  )}
                  <p className="mt-2 font-medium">{instructions(m)}</p>
                  <p className="mt-1 text-xs text-ink-soft" dir="auto">
                    {t("On your paper:")} <bdi>{m.line}</bdi>
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
      {found.appointments.length > 0 && (
        <Card title={t("Visits to arrange")}>
          <ul className="space-y-2 text-sm">
            {found.appointments.map((a) => (
              <li key={a.line}>
                <span dir="auto">{a.line}</span>
                {a.inDays !== undefined && <span className="block font-medium">{t("Around {date}", { date: later(a.inDays) })}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {found.medicines.length > 0 && (
        <Card title={t("Questions to ask at your next visit")}>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {questions(found).map((q) => (
              <li key={t(q.message, q.values)}>{t(q.message, q.values)}</li>
            ))}
          </ul>
        </Card>
      )}
      {found.terms.length > 0 && (
        <Card title={t("Words explained")}>
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            {found.terms.map(({ term, meaning }) => (
              <div key={term} className="contents">
                <dt className="font-semibold">
                  <bdi>{term}</bdi>
                </dt>
                <dd className="mb-1">{t(meaning)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
      {found.unexplained.length > 0 && (
        <Card title={t("Lines we could not explain")} hint={t("Nothing was left out: read these with your doctor or pharmacist.")}>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {found.unexplained.map((line) => (
              <li key={line} dir="auto">
                {line}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );

  return (
    <>
      <PageHeader title={t("Explain my papers")} subtitle={t("Paste a prescription or discharge paper to get your day, your medicines and the words in plain language.")} />
      <div className="space-y-4">
        <Card>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              ask();
              setEarlier(before);
            }}
          >
            <DocumentInput label={t("Your prescription or discharge paper")} value={input} onChange={setInput} example={t(EXAMPLE)} placeholder={t("One medicine or instruction on each line")} />
            <div className="max-w-xs">
              <Field label={t("Date you start")} type="date" value={start} onChange={(event) => setStart(event.target.value)} />
            </div>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">{t("Compare with the medicines you took before")}</summary>
              <textarea
                aria-label={t("The medicines you took before, one on each line")}
                placeholder={t("The medicines you took before, one on each line")}
                dir="auto"
                rows={5}
                maxLength={5000}
                value={before}
                onChange={(event) => setBefore(event.target.value)}
                spellCheck={false}
                className="w-full rounded-lg border border-line bg-surface p-3 text-base leading-relaxed sm:text-sm"
              />
            </details>
            <Button type="submit" variant="primary" disabled={!input.trim()}>
              <BookOpen aria-hidden className="size-4" /> {t("Explain")}
            </Button>
          </form>
        </Card>

        <div aria-live="polite" className="space-y-4">
          {nothing && (
            <Empty title={t("Nothing to explain was found")}>
              <p>{t("Put each medicine on its own line, with how often to take it.")}</p>
            </Empty>
          )}
          {found && !nothing && (
            <>
              <Warning>{t("This is help with reading, not medical advice. Your paper and your doctor come first.")}</Warning>
              <div className="flex flex-wrap gap-2">
                <PrintButton>{results}</PrintButton>
                <ReadAloud key={asked} from={answer} />
                <Button
                  onClick={() =>
                    saveFile(
                      new Blob([calendar(found, from, { take: (name) => t("Take {name}", { name }), visit: t("Medical visit") })], { type: "text/calendar;charset=utf-8" }),
                      "plainchart.ics",
                    )
                  }
                  disabled={!found.medicines.length && !found.appointments.some((a) => a.inDays !== undefined)}
                >
                  <CalendarPlus aria-hidden className="size-4" /> {t("Add to my calendar")}
                </Button>
              </div>
              <div ref={answer} className="space-y-4">
                {results}
              </div>
              <p className="flex items-center gap-2 text-xs text-ink-soft">
                <Stethoscope aria-hidden className="size-4 shrink-0" />
                {t("The list of dangerous combinations is short. Finding none does not mean your medicines are safe together.")}
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
