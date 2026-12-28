/** Hide the details of a whole folder of notes with the same settings, and download them as one file. */
import { Download, Files } from "lucide-react";
import { useRef, useState } from "react";
import { t, useLanguage } from "../i18n";
import { saveFile } from "../lib/api";
import { findDetails, loadModel, type Strictness, tidy } from "../lib/deid/engine";
import { Redactor, type Style } from "../lib/deid/redact";
import { AppError } from "../lib/errors";
import { readDocument } from "../lib/files";
import { whole } from "../lib/format";
import { LABEL_NAMES } from "../lib/labels";
import { adjust, type Words } from "../lib/words";
import { ACCEPTED } from "./DocumentInput";
import { Button, Card, ErrorNote } from "./ui";

const MOST_FILES = 20;

interface Done {
  name: string;
  text?: string;
  count?: number;
  error?: unknown;
}

export function ManyFiles({ country, strictness, style, words }: { country: string; strictness: Strictness; style: Style; words: Words }) {
  const language = useLanguage();
  const picker = useRef<HTMLInputElement>(null);
  const [done, setDone] = useState<Done[]>([]);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState<unknown>(null);

  async function run(chosen: File[]) {
    const files = chosen.slice(0, MOST_FILES);
    setError(null);
    setDone([]);
    setLeft(files.length);
    try {
      await loadModel(() => {});
      const redactor = new Redactor(country || undefined); // one for all: a person keeps one stand-in name
      for (const [at, file] of files.entries()) {
        let result: Done;
        try {
          const text = tidy((await readDocument(file, language)).text);
          const spans = adjust(text, await findDetails(text, country || undefined, strictness, () => {}), words);
          result = { name: file.name, count: spans.length, text: redactor.apply(text, spans, style, (label) => t(LABEL_NAMES[label])) };
        } catch (problem) {
          result = { name: file.name, error: problem }; // one bad file does not stop the rest
        }
        setDone((all) => [...all, result]);
        setLeft(files.length - at - 1);
      }
    } catch (problem) {
      setError(problem);
    } finally {
      setLeft(0);
      picker.current!.value = "";
    }
  }

  const ready = done.filter((d) => d.text !== undefined);
  const together = ready.map((d) => `===== ${d.name} =====\n${d.text}`).join("\n\n");

  return (
    <Card title={t("Many files at once")} hint={t("Up to {count} files, with the settings above. Read each result before you share it.", { count: MOST_FILES })}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button busy={left > 0} onClick={() => picker.current!.click()}>
            <Files aria-hidden className="size-4" /> {t("Choose files")}
          </Button>
          <input ref={picker} type="file" multiple tabIndex={-1} aria-label={t("Choose files")} accept={ACCEPTED} className="hidden" onChange={(event) => void run([...(event.target.files ?? [])])} />
          {ready.length > 0 && left === 0 && (
            <Button onClick={() => saveFile(new Blob([together], { type: "text/plain;charset=utf-8" }), "hidden-files.txt")}>
              <Download aria-hidden className="size-4" /> {t("Download all")}
            </Button>
          )}
        </div>
        {error !== null && <ErrorNote error={error} />}
        <p role="status" className="text-sm text-ink-soft">
          {left > 0 ? t("{count} files still to read", { count: whole(left) }) : ""}
        </p>
        <ul className="space-y-2 text-sm">
          {done.map((d, i) => (
            <li key={`${i} ${d.name}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-2">
              <bdi className="font-medium wrap-anywhere">{d.name}</bdi>
              {d.error ? (
                <span className="text-warn">{d.error instanceof AppError ? t(d.error.message, d.error.values) : t("This file could not be read.")}</span>
              ) : (
                <span className="text-ink-soft">{t("{count} details hidden", { count: whole(d.count!) })}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
