// @vitest-environment node
/** The browser must tokenize, decode and match exactly as Python did in training. */
import { describe, expect, it } from "vitest";
import { LABELS, spans, windows } from "../lib/deid/decode";
import { find } from "../lib/deid/rules";
import { Tokenizer } from "../lib/deid/tokenizer";
import vocab from "../../../artifacts/deid/vocab.json?raw";
import cases from "./parity.json";

const tokenizer = new Tokenizer(JSON.parse(vocab));

const fake = (id: number) => {
  const hidden = ((id * 7919) % 100) / 100;
  const row = [1 - hidden, ...Array<number>(LABELS.length - 1).fill(hidden / 20)];
  row[1 + (id % (LABELS.length - 1))]! += hidden / 2;
  return row;
};

describe.each(cases)("text %#", ({ text, country, tokens, windows: cut, decoded, rules }) => {
  const chars = [...text];
  const mine = tokenizer.encode(chars);

  it("splits into the same pieces", () => {
    expect(mine.map((t) => [t.id, t.start, t.end])).toEqual(tokens);
    expect(windows(chars, mine, 40)).toEqual(cut);
  });

  it("decodes the same spans", () => {
    const found = spans(chars, mine, mine.map((t) => fake(t.id)), 0.55);
    expect(found.map((s) => [s.start, s.end, s.label])).toEqual(decoded);
  });

  it("finds the same details by rule", () => {
    expect(find(text, country ?? undefined).map((s) => [s.start, s.end, s.label])).toEqual(rules);
  });
});
