/**
 * The tokenizer the model was trained with. It mirrors ml/plainchart_ml/tokenizer.py line for line,
 * and a test holds the two to the same output. Positions are in code points, as in Python.
 */
export interface Token {
  id: number;
  start: number;
  end: number;
}

export const BOS = 0;
export const EOS = 2;
export const UNK = 3;
const MARK = "▁";
const SPACE = /^[ \t\n\r\f\v\u00a0\u2028\u2029\u3000]$/u;

export class Tokenizer {
  private ids = new Map<string, number>();
  private scores: number[] = [];
  private longest = 1;
  private unknown = 0;
  private cache = new Map<string, Token[]>();

  constructor(vocab: [string, number][]) {
    let lowest = 0;
    vocab.forEach(([piece, score], i) => {
      this.scores.push(score);
      lowest = Math.min(lowest, score);
      if (i > UNK) {
        this.ids.set(piece, i);
        this.longest = Math.max(this.longest, [...piece].length);
      }
    });
    this.unknown = lowest - 10;
  }

  /** Best segmentation of one space-free run, with positions within it. */
  private split(chunk: string[]): Token[] {
    const key = chunk.join("");
    const known = this.cache.get(key);
    if (known) return known;
    const text = [MARK];
    const source = [0];
    chunk.forEach((char, index) => {
      for (const piece of char.normalize("NFKC")) {
        if (!/^\s$/u.test(piece)) {
          text.push(piece);
          source.push(index);
        }
      }
    });
    const size = text.length;
    const best = new Array<number>(size + 1).fill(-Infinity);
    const back: [number, number][] = Array.from({ length: size + 1 }, () => [0, UNK]);
    best[0] = 0;
    for (let i = 0; i < size; i++) {
      let single = false;
      let piece = "";
      for (let j = i + 1; j <= Math.min(size, i + this.longest); j++) {
        piece += text[j - 1];
        const found = this.ids.get(piece);
        if (found === undefined) continue;
        single ||= j === i + 1;
        const score = best[i]! + this.scores[found]!;
        if (score > best[j]!) {
          best[j] = score;
          back[j] = [i, found];
        }
      }
      if (!single && best[i]! + this.unknown > best[i + 1]!) {
        best[i + 1] = best[i]! + this.unknown;
        back[i + 1] = [i, UNK];
      }
    }
    const pieces: [number, number, number][] = [];
    for (let at = size; at > 0; ) {
      const [start, found] = back[at]!;
      pieces.push([found, start, at]);
      at = start;
    }
    const out: Token[] = [];
    for (const [id, i, j] of pieces.reverse()) {
      const start = i ? source[i]! : 0;
      const end = j > 1 ? source[j - 1]! + 1 : 0;
      const last = out.at(-1);
      if (id === UNK && last?.id === UNK) last.end = end;
      else out.push({ id, start, end });
    }
    if (this.cache.size > 50_000) this.cache.clear();
    this.cache.set(key, out);
    return out;
  }

  /** `chars` is the text as code points: `[...text]`. */
  encode(chars: string[]): Token[] {
    const out: Token[] = [];
    let from = -1;
    for (let i = 0; i <= chars.length; i++) {
      const inside = i < chars.length && !SPACE.test(chars[i]!);
      if (inside && from < 0) from = i;
      if (!inside && from >= 0) {
        for (const t of this.split(chars.slice(from, i))) out.push({ id: t.id, start: from + t.start, end: from + t.end });
        from = -1;
      }
    }
    return out;
  }
}
