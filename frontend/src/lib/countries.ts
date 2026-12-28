/** Every country, named in the reader's language. The same codes as the date-order table. */
import orders from "../../../ml/plainchart_ml/countries.json";
import { locale } from "../i18n";
import { recall } from "./storage";

export function countries(): { code: string; name: string }[] {
  const names = new Intl.DisplayNames([locale()], { type: "region" });
  const collator = new Intl.Collator(locale());
  return Object.keys(orders)
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .filter((c) => c.name !== c.code)
    .sort((a, b) => collator.compare(a.name, b.name));
}

/** The one chosen before, else the one the browser's settings name, else none. */
export function likelyCountry(): string {
  const wanted = [recall("country"), ...navigator.languages.map((tag) => new Intl.Locale(tag).region)];
  return wanted.find((code) => code && code in orders) ?? "";
}
