/**
 * Replace what was found: with its kind, with a black bar, or with a made-up stand-in.
 * One `Redactor` keeps the same stand-in for the same detail and one date shift, so that a set
 * of documents still reads as one story.
 */
import dates from "../../../../ml/plainchart_ml/countries.json";
import surrogates from "../../../../ml/plainchart_ml/surrogates.json";
import type { Label, Span } from "./decode";
import { plainDigits } from "./rules";

export type Style = "label" | "mask" | "surrogate";
type Lists = { first: string[]; last: string[]; city: string[]; org: string[]; address: string[] };
const LISTS = surrogates as Record<string, Lists>;
const ORDERS = dates as Record<string, string>;

const scriptOf = (text: string) =>
  /\p{Script=Arabic}/u.test(text) ? "arabic" : /\p{Script=Cyrillic}/u.test(text) ? "cyrillic" : /\p{Script=Devanagari}/u.test(text) ? "devanagari" : /\p{Script=Han}/u.test(text) ? "han" : "latin";

/** From 0 up to `below`, each equally likely: draws past the last whole round are thrown away. */
const random = (below: number) => {
  const whole = 2 ** 32 - (2 ** 32 % below);
  let draw: number;
  do draw = crypto.getRandomValues(new Uint32Array(1))[0]!;
  while (draw >= whole);
  return draw % below;
};
const two = (n: number) => String(n).padStart(2, "0");

export class Redactor {
  private chosen = new Map<string, string>();
  readonly shift = (30 + random(300)) * (random(2) ? 1 : -1); // days

  constructor(private country?: string) {}

  private remember(key: string, make: () => string) {
    let value = this.chosen.get(key);
    if (value === undefined) {
      value = make();
      this.chosen.set(key, value);
    }
    return value;
  }

  private pick(choices: string[], key: string) {
    return this.remember(key, () => choices[random(choices.length)]!);
  }

  /** Word by word, so that "Smith" and "John Smith" stay the same person. */
  private name(value: string) {
    const script = scriptOf(value);
    const lists = LISTS[script]!;
    if (script === "han") return this.pick(lists.last, `l:${value[0]}`) + this.pick(lists.first, `f:${value.slice(1)}`);
    const words = value.split(/[\s,]+/u).filter(Boolean);
    return words.map((word, i) => this.pick(i === words.length - 1 ? lists.last : lists.first, `n:${word.toLocaleLowerCase()}`)).join(" ");
  }

  private moved(year: number, month: number, day: number): [number, number, number] | null {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    date.setUTCDate(date.getUTCDate() + this.shift);
    return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
  }

  private date(value: string): string {
    const plain = plainDigits(value);
    const cjk = /^(\d{4})(\s?年\s?)(\d{1,2})(\s?月\s?)(\d{1,2})(\s?日)$/u.exec(plain);
    if (cjk) {
      const moved = this.moved(Number(cjk[1]), Number(cjk[3]), Number(cjk[5]));
      if (moved) return `${moved[0]}${cjk[2]}${moved[1]}${cjk[4]}${moved[2]}${cjk[6]}`;
    }
    const numeric = /^(\d{1,4})([/.-])(\d{1,2})\2(\d{1,4})$/u.exec(plain);
    if (numeric) {
      const [, first, mark, second, third] = numeric as unknown as [string, string, string, string, string];
      if (first.length === 4) {
        const moved = this.moved(Number(first), Number(second), Number(third));
        if (moved) return `${moved[0]}${mark}${two(moved[1])}${mark}${two(moved[2])}`;
      } else {
        const year = Number(third) + (third.length === 4 ? 0 : Number(third) < 40 ? 2000 : 1900);
        let [day, month] = [Number(first), Number(second)];
        const american = (ORDERS[this.country ?? ""] === "mdy" && mark !== ".") || month > 12;
        if (american) [day, month] = [month, day];
        const moved = this.moved(year, month, day);
        if (moved) {
          const [left, right] = american ? [moved[1], moved[2]] : [moved[2], moved[1]];
          return `${two(left)}${mark}${two(right)}${mark}${third.length === 4 ? moved[0] : two(moved[0] % 100)}`;
        }
      }
    }
    return "[DATE]"; // written in words, or impossible: hide it rather than guess
  }

  private scramble(value: string) {
    return this.remember(`s:${value}`, () =>
      [...value].map((c) => (/\p{Nd}/u.test(c) ? String(random(10)) : /[A-Z]/.test(c) ? String.fromCharCode(65 + random(26)) : /[a-z]/.test(c) ? String.fromCharCode(97 + random(26)) : c)).join(""),
    );
  }

  standIn(value: string, label: Label): string {
    const lists = LISTS[scriptOf(value)]!;
    const key = `${label}:${value.toLocaleLowerCase()}`;
    switch (label) {
      case "NAME":
        return this.name(value);
      case "DATE":
        return this.date(value);
      case "AGE":
        return /^\d+$/.test(plainDigits(value)) && Number(plainDigits(value)) > 89 ? "90+" : value;
      case "EMAIL":
        return this.remember(key, () => `person${random(10_000)}@example.org`);
      case "WEB":
        return "https://example.org";
      case "CITY":
        return this.pick(lists.city, key);
      case "ORG":
        return this.pick(lists.org, key);
      case "ADDRESS":
        return this.pick(lists.address, key);
      default:
        return this.scramble(value);
    }
  }

  replacement(value: string, label: Label, style: Style, names: (label: Label) => string = (l) => l) {
    if (style === "mask") return "█".repeat([...value].length);
    return style === "surrogate" ? this.standIn(value, label) : `[${names(label)}]`;
  }

  apply(text: string, found: Span[], style: Style, names?: (label: Label) => string) {
    let out = "";
    let at = 0;
    for (const span of found) {
      out += text.slice(at, span.start) + this.replacement(text.slice(span.start, span.end), span.label, style, names);
      at = span.end;
    }
    return out + text.slice(at);
  }
}
