/** Words to hide every time, and words to leave alone. Kept on this device only. */
import { t } from "../i18n";
import { recall, remember } from "../lib/storage";
import type { Words } from "../lib/words";
import { Field } from "./ui";

export const savedWords = (): Words => ({ hide: recall("hide-words") ?? "", keep: recall("keep-words") ?? "" });

export function WordLists({ words, onChange }: { words: Words; onChange: (words: Words) => void }) {
  const set = (name: keyof Words, value: string) => {
    remember(`${name}-words`, value);
    onChange({ ...words, [name]: value });
  };
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">{t("Your own word lists")}</summary>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("Always hide")} hint={t("Such as your hospital's name. Separate words with commas.")} value={words.hide} onChange={(event) => set("hide", event.target.value)} maxLength={500} autoComplete="off" dir="auto" />
        <Field label={t("Never hide")} hint={t("Such as a disease named after a person. Saved on this device: do not list patients here.")} value={words.keep} onChange={(event) => set("keep", event.target.value)} maxLength={500} autoComplete="off" dir="auto" />
      </div>
    </details>
  );
}
