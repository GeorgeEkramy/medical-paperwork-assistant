/** Numbers and dates in the reader's language. */
import { locale } from "../i18n";

const number = (value: number, options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale(), options).format(value);

export const whole = (value: number) => number(value, { maximumFractionDigits: 0 });
/** Always the same number of places, so that scores in a column line up: 0.80, not 0.8. */
export const decimal = (value: number, digits = 2) => number(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const percent = (value: number, digits = 0) =>
  number(value, { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits });
export const listOf = (items: string[], type: "conjunction" | "disjunction" = "conjunction") =>
  new Intl.ListFormat(locale(), { type }).format(items);
export const dayOf = (date: Date) => new Intl.DateTimeFormat(locale(), { dateStyle: "medium" }).format(date);
export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

/** A probability: never "0%" or "100%", which no model can promise. The mark keeps "<" and ">" on the left in right-to-left text. */
export const chance = (p: number) => {
  if (p > 0 && p < 0.001) return `\u200e<${percent(0.001, 1)}`;
  if (p > 0.99) return `\u200e>${percent(0.99)}`;
  return percent(p, p < 0.1 ? 1 : 0);
};

/** The numbers that fill a sentence, written the reader's way. */
export const numbers = (values: Record<string, string | number> = {}) =>
  Object.fromEntries(Object.entries(values).map(([key, v]) => [key, typeof v === "number" ? number(v, { maximumFractionDigits: 2 }) : v]));
