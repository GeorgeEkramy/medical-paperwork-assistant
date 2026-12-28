/** The person's own lists: words to hide every time, and words the finder should leave alone. */
import { type Label, merge, type Span } from "./deid/decode";

export interface Words {
  hide: string;
  keep: string;
}

export const split = (text: string) => text.split(/[,\n،、，]/).map((word) => word.trim()).filter(Boolean);

/** Every place these words appear, whatever their capitals. */
export function occurrences(text: string, words: { word: string; label: Label }[]): Span[] {
  return words.flatMap(({ word, label }) => {
    const wanted = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
    return [...text.matchAll(wanted)].map((found) => ({ start: found.index, end: found.index + found[0].length, label, score: 1 }));
  });
}

export function adjust(text: string, spans: Span[], { hide, keep }: Words): Span[] {
  const kept = new Set(split(keep).map((word) => word.toLowerCase()));
  const left = spans.filter((s) => !kept.has(text.slice(s.start, s.end).toLowerCase()));
  return merge([...left, ...occurrences(text, split(hide).map((word) => ({ word, label: "ORG" })))]);
}
