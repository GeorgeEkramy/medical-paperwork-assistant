/** Where a text comes in: typed, pasted, read from a file, or an example to try. */
import { FileUp, Sparkles } from "lucide-react";
import { useId, useRef, useState } from "react";
import { type Language, LANGUAGES, t, useLanguage } from "../i18n";
import { countries, likelyCountry } from "../lib/countries";
import { whole } from "../lib/format";
import { MOST_CHARS, readDocument } from "../lib/files";
import { remember } from "../lib/storage";
import { Button, ErrorNote, Select, Warning } from "./ui";

export const ACCEPTED = ".txt,.md,.csv,.pdf,.png,.jpg,.jpeg,.webp,.bmp,text/plain,application/pdf,image/*";

export function DocumentInput({ label, value, onChange, example, rows = 10, placeholder }: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  example: string;
  rows?: number;
  placeholder?: string;
}) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const shown = useLanguage();
  const [chosen, setChosen] = useState<Language | null>(null);
  const [share, setShare] = useState<number | null>(null); // of the picture read so far
  const [seen, setSeen] = useState(false);
  const paper = chosen ?? shown;

  async function open(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const opened = await readDocument(file, paper, setShare);
      setSeen(opened.seen);
      onChange(opened.text.slice(0, MOST_CHARS));
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(false);
      setShare(null);
      picker.current!.value = ""; // the same file can be chosen again
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        dir="auto"
        rows={rows}
        value={value}
        maxLength={MOST_CHARS}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={`${id}-count`}
        className="w-full rounded-lg border border-line bg-surface p-3 text-base leading-relaxed sm:text-sm"
        spellCheck={false}
      />
      <p id={`${id}-count`} className="text-xs text-ink-soft">
        {t("{count} of {most} characters", { count: value.length, most: MOST_CHARS })}
      </p>
      {error !== null && <ErrorNote error={error} />}
      {share !== null && (
        <label role="status" className="block text-sm">
          {t("Reading the picture")} ({whole(share * 100)}%)
          <progress className="mt-1 block w-full" max={1} value={share} />
        </label>
      )}
      {seen && value && <Warning>{t("Read from a picture. Compare every line with the paper, above all names and numbers.")}</Warning>}
      <div className="flex flex-wrap items-end gap-2">
        <Button busy={busy} onClick={() => picker.current!.click()}>
          <FileUp aria-hidden className="size-4" /> {t("Open a file or a photo")}
        </Button>
        <input ref={picker} type="file" tabIndex={-1} aria-label={t("Open a file or a photo")} accept={ACCEPTED} className="hidden" onChange={(event) => void open(event.target.files?.[0])} />
        <Button onClick={() => onChange(example)}>
          <Sparkles aria-hidden className="size-4" /> {t("Try an example")}
        </Button>
        {value && <Button onClick={() => onChange("")}>{t("Clear")}</Button>}
        <div className="ms-auto">
          <Select label={t("Language on a photo")} value={paper} onChange={(event) => setChosen(event.target.value as Language)}>
            {Object.entries(LANGUAGES).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </div>
  );
}

export function useCountry() {
  const [country, setCountry] = useState(likelyCountry);
  return [
    country,
    (code: string) => {
      setCountry(code);
      remember("country", code);
    },
  ] as const;
}

export function CountrySelect({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <Select label={t("Country of the document")} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{t("Not chosen")}</option>
      {countries().map((c) => (
        <option key={c.code} value={c.code}>
          {c.name}
        </option>
      ))}
    </Select>
  );
}
