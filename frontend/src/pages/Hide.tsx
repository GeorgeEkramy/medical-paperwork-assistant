/** Hide what identifies a patient. The text never leaves this device unless the person saves it. */
import { EyeOff, HeartHandshake, ReceiptText } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { CopyRow } from "../components/CopyRow";
import { CountrySelect, DocumentInput, useCountry } from "../components/DocumentInput";
import { FoundText, keyOf, UNSURE } from "../components/FoundText";
import { ManyFiles } from "../components/ManyFiles";
import { SaveDocument } from "../components/SaveDocument";
import { savedWords, WordLists } from "../components/WordLists";
import { Button, Card, ErrorNote, Field, PageHeader, Select, Warning } from "../components/ui";
import { msg, t } from "../i18n";
import type { Label, Span } from "../lib/deid/decode";
import { findDetails, loadModel, type Strictness, tidy } from "../lib/deid/engine";
import { Redactor, type Style } from "../lib/deid/redact";
import { whole } from "../lib/format";
import { handOver } from "../lib/handoff";
import { LABEL_NAMES } from "../lib/labels";
import { adjust, occurrences } from "../lib/words";

const EXAMPLE = `Discharge summary — City General Hospital
Patient: Sarah Johnson, 67 years, MRN 4471902.
Admitted 03/04/2026, discharged 09/04/2026.
Address: 42 Maple Street, Springfield. Phone (555) 123-4567, sarah.j@example.com.
Diagnosis: community acquired pneumonia, HTN.
Amoxicillin 500 mg 1 cap PO TID for 7 days
Follow up with Dr. Michael Chen in 2 weeks.`;

const STYLES: Record<Style, string> = {
  label: msg("Its kind, like [NAME]"),
  mask: msg("A black bar ████"),
  surrogate: msg("A made-up stand-in"),
};

export default function Hide() {
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const [country, setCountry] = useCountry();
  const [strictness, setStrictness] = useState<Strictness>("strict");
  const [style, setStyle] = useState<Style>("label");
  const [result, setResult] = useState<{ text: string; spans: Span[]; redactor: Redactor } | null>(null);
  const [added, setAdded] = useState<{ word: string; label: Label }[]>([]);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [words, setWords] = useState(savedWords);
  const [progress, setProgress] = useState<{ step: string; share: number } | null>(null);
  const [error, setError] = useState<unknown>(null);

  const change = (text: string) => {
    // Start the one-time download as soon as there is something to hide, not when the button is pressed.
    if (text) void loadModel().catch(() => {}); // a failure is reported when the button is pressed
    setInput(text);
    setResult(null);
    setError(null);
  };

  async function hide() {
    const text = tidy(input);
    setError(null);
    setResult(null);
    try {
      setProgress({ step: msg("Getting the model ready"), share: 0 });
      await loadModel((share) => setProgress({ step: msg("Getting the model ready"), share }));
      setProgress({ step: msg("Reading the text"), share: 0 });
      const spans = await findDetails(text, country || undefined, strictness, (share) => setProgress({ step: msg("Reading the text"), share }));
      setShown(new Set());
      setAdded([]);
      setResult({ text, spans, redactor: new Redactor(country || undefined) });
    } catch (problem) {
      setError(problem);
    } finally {
      setProgress(null);
    }
  }

  const spans = useMemo(() => (result ? adjust(result.text, [...result.spans, ...occurrences(result.text, added)], words) : []), [result, added, words]);
  const hidden = spans.filter((s) => !shown.has(keyOf(s)));
  // Stand-ins are drawn at random once per result, so this is stable while switches are pressed.
  const output = result ? result.redactor.apply(result.text, hidden, style, (label) => t(LABEL_NAMES[label])) : "";
  const unsure = spans.filter((s) => s.score < UNSURE).length;
  const counts = Object.entries(hidden.reduce<Record<string, number>>((all, s) => ({ ...all, [s.label]: (all[s.label] ?? 0) + 1 }), {}));

  function addWord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const word = tidy(String(form.get("word") ?? "")).trim();
    if (word) setAdded([...added, { word, label: form.get("label") as Label }]);
    event.currentTarget.reset();
  }

  const goTo = (path: string) => {
    handOver(output);
    void navigate(path);
  };

  return (
    <>
      <PageHeader title={t("Hide patient details")} subtitle={t("Names, numbers, dates and addresses are found and hidden on this device. Nothing is uploaded.")} />
      <div className="space-y-4">
        <Card>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void hide();
            }}
          >
            <DocumentInput label={t("Text with patient details")} value={input} onChange={change} example={EXAMPLE} placeholder={t("Type or paste a note, a report or a letter")} />
            <div className="grid gap-3 sm:grid-cols-3">
              <CountrySelect value={country} onChange={setCountry} />
              <Select label={t("How careful")} value={strictness} onChange={(event) => setStrictness(event.target.value as Strictness)}>
                <option value="strict">{t("Very careful: hides more, may hide too much")}</option>
                <option value="balanced">{t("Balanced")}</option>
              </Select>
              <Select label={t("Replace each detail with")} value={style} onChange={(event) => setStyle(event.target.value as Style)}>
                {Object.entries(STYLES).map(([value, name]) => (
                  <option key={value} value={value}>
                    {t(name)}
                  </option>
                ))}
              </Select>
            </div>
            <WordLists words={words} onChange={setWords} />
            <Button type="submit" variant="primary" busy={progress !== null} disabled={!input.trim()}>
              <EyeOff aria-hidden className="size-4" /> {t("Hide details")}
            </Button>
            {progress && (
              <div role="status">
                <label className="block text-sm">
                  {t(progress.step)} ({whole(progress.share * 100)}%)
                  <progress className="mt-1 block w-full" max={1} value={progress.share} />
                </label>
                <p className="text-xs text-ink-soft">{t("The first time, the model is downloaded to this device. Later it starts much faster, even without a connection.")}</p>
              </div>
            )}
            {error !== null && <ErrorNote error={error} onRetry={() => void hide()} />}
          </form>
        </Card>

        {result && (
          <>
            <Warning>{t("No tool finds everything. Read the whole text before you share it, and add anything that was missed.")}</Warning>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Card title={t("What was found")} hint={unsure ? t("{count} marked with ? are less certain: check them first.", { count: whole(unsure) }) : t("Press a mark to show that detail after all.")}>
                <div className="space-y-3">
                  <FoundText
                    text={result.text}
                    spans={spans}
                    shown={shown}
                    onToggle={(key) => {
                      const next = new Set(shown);
                      if (!next.delete(key)) next.add(key);
                      setShown(next);
                    }}
                  />
                  <form onSubmit={addWord} className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                    <Field label={t("Missed something? Type it as written")} name="word" required maxLength={100} autoComplete="off" dir="auto" />
                    <Select label={t("Kind")} name="label" defaultValue="NAME">
                      {Object.entries(LABEL_NAMES).map(([value, name]) => (
                        <option key={value} value={value}>
                          {t(name)}
                        </option>
                      ))}
                    </Select>
                    <Button type="submit">{t("Hide it too")}</Button>
                  </form>
                </div>
              </Card>
              <Card title={t("Text to share")}>
                <div className="space-y-3">
                  <p role="status" className="text-sm text-ink-soft">
                    {hidden.length
                      ? counts.map(([label, count]) => `${t(LABEL_NAMES[label as Label])}: ${whole(count)}`).join(" · ")
                      : t("Nothing is hidden in this text.")}
                  </p>
                  <div dir="auto" tabIndex={0} role="region" aria-label={t("Text to share")} className="max-h-96 overflow-y-auto rounded-lg bg-raised p-3 text-sm wrap-anywhere whitespace-pre-wrap">
                    {output}
                  </div>
                  <CopyRow text={output} filename="hidden.txt">
                    <Button onClick={() => goTo("/explain")}>
                      <HeartHandshake aria-hidden className="size-4" /> {t("Explain it")}
                    </Button>
                    <Button onClick={() => goTo("/bill")}>
                      <ReceiptText aria-hidden className="size-4" /> {t("Check it as a bill")}
                    </Button>
                  </CopyRow>
                </div>
              </Card>
            </div>
            <SaveDocument text={output} />
          </>
        )}
        <ManyFiles country={country} strictness={strictness} style={style} words={words} />
      </div>
    </>
  );
}
