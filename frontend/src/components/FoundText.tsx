/**
 * The person's own text with what was found marked in it. Each mark is a switch: press it to
 * show that detail after all. Unsure ones carry a question mark so they can be checked first.
 */
import { t } from "../i18n";
import type { Span } from "../lib/deid/decode";
import { LABEL_NAMES } from "../lib/labels";
import { cx } from "./ui";

export const UNSURE = 0.9;
export const keyOf = (span: Span) => `${span.start}-${span.end}`;

export function FoundText({ text, spans, shown, onToggle }: { text: string; spans: Span[]; shown: Set<string>; onToggle: (key: string) => void }) {
  const parts = [];
  let at = 0;
  for (const span of spans) {
    const key = keyOf(span);
    const hidden = !shown.has(key);
    parts.push(
      text.slice(at, span.start),
      <button
        key={key}
        type="button"
        aria-pressed={hidden}
        onClick={() => onToggle(key)}
        title={hidden ? t("Hidden. Press to show it.") : t("Shown. Press to hide it.")}
        className="mx-0.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded text-start align-middle" // the tap area
      >
        <span className={cx("rounded px-1.5 leading-7", hidden ? "bg-raised font-medium underline decoration-brand decoration-2" : "border border-dashed border-warn")}>
          <bdi>{text.slice(span.start, span.end)}</bdi>
          <span className="ms-1 text-xs text-ink-soft">
            {t(LABEL_NAMES[span.label])}
            {span.score < UNSURE && <span aria-label={t("unsure")}> ?</span>}
          </span>
        </span>
      </button>,
    );
    at = span.end;
  }
  parts.push(text.slice(at));
  return (
    <div dir="auto" className="rounded-lg border border-line p-3 text-sm leading-[3rem] wrap-anywhere whitespace-pre-wrap">
      {parts}
    </div>
  );
}
