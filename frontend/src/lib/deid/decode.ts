/** From token probabilities to the text to hide. Mirrors ml/plainchart_ml/decode.py. */
import type { Token } from "./tokenizer";

export const LABELS = ["O", "NAME", "DATE", "AGE", "PHONE", "EMAIL", "ID", "ADDRESS", "CITY", "ORG", "WEB"] as const;
export type Label = Exclude<(typeof LABELS)[number], "O">;

export interface Span {
  start: number;
  end: number;
  label: Label;
  score: number;
}

export const WINDOW = 126;
const JOINERS = /^[ \t\-./,:()+_@']{0,3}$/u;
const WORDY = /^[\p{L}\p{M}\p{N}]$/u;
const CJK = /^[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]$/u;
const TRIM = new Set(" \t\r\n.,;:!?()[]{}<>\"'、。，：；（）");
const wordy = (char: string) => WORDY.test(char) && !CJK.test(char);

/** Cut a long document into [first, last+1] token ranges, at a line end where possible. */
export function windows(chars: string[], tokens: Token[], size = WINDOW): [number, number][] {
  const out: [number, number][] = [];
  for (let at = 0; at < tokens.length; ) {
    let stop = Math.min(at + size, tokens.length);
    if (stop < tokens.length) {
      let line = 0;
      let space = 0;
      for (let i = at + Math.floor(size / 2); i < stop; i++) {
        const between = chars.slice(tokens[i - 1]!.end, tokens[i]!.start);
        if (between.includes("\n")) line = i;
        else if (between.length) space = i;
      }
      stop = line || space || stop;
    }
    out.push([at, stop]);
    at = stop;
  }
  return out;
}

/** Add a span that starts no earlier than the ones already there, joining any overlap. */
function add(out: Span[], next: Span) {
  let span = next;
  while (out.length && out.at(-1)!.end > span.start) {
    const other = out.pop()!;
    span = {
      start: Math.min(span.start, other.start),
      end: Math.max(span.end, other.end),
      label: span.score >= other.score ? span.label : other.label,
      score: Math.max(span.score, other.score),
    };
  }
  out.push(span);
}

/** Several finders' spans as one ordered list without overlaps (the surer label wins). */
export function merge(found: Span[]): Span[] {
  const out: Span[] = [];
  const order = (a: Span, b: Span) => a.start - b.start || a.end - b.end || (a.label < b.label ? -1 : a.label > b.label ? 1 : a.score - b.score);
  for (const span of [...found].sort(order)) add(out, span);
  return out;
}

/** `probabilities[i]` holds one value per label for token `i`. Positions are in code points. */
export function spans(chars: string[], tokens: Token[], probabilities: ArrayLike<number>[], threshold: number): Span[] {
  const found: { start: number; end: number; label: Label; scores: number[] }[] = [];
  tokens.forEach((token, t) => {
    const row = probabilities[t]!;
    const hidden = 1 - row[0]!;
    if (token.end <= token.start || hidden <= threshold) return;
    let best = 1;
    for (let i = 2; i < LABELS.length; i++) if (row[i]! > row[best]!) best = i;
    const label = LABELS[best] as Label;
    const last = found.at(-1);
    if (last && last.label === label && JOINERS.test(chars.slice(last.end, token.start).join(""))) {
      last.end = token.end;
      last.scores.push(hidden);
    } else found.push({ start: token.start, end: token.end, label, scores: [hidden] });
  });
  const out: Span[] = [];
  for (const { label, scores, ...at } of found) {
    let { start, end } = at;
    while (start > 0 && wordy(chars[start]!) && wordy(chars[start - 1]!)) start--;
    while (end < chars.length && wordy(chars[end - 1]!) && wordy(chars[end]!)) end++;
    while (start < end && TRIM.has(chars[start]!)) start++;
    while (end > start && TRIM.has(chars[end - 1]!)) end--;
    if (start < end) add(out, { start, end, label, score: scores.reduce((a, b) => a + b, 0) / scores.length });
  }
  return out;
}
