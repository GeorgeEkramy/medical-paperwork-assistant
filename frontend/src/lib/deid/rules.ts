/**
 * Exact rules for details with a fixed shape. The patterns are the same file the server reads
 * (ml/plainchart_ml/rules.json); the checks mirror rules.py. Positions are UTF-16, as in JavaScript.
 */
import table from "../../../../ml/plainchart_ml/rules.json";
import { merge, type Label, type Span } from "./decode";

interface Rule {
  label: string;
  re: string;
  flags?: string;
  group?: number;
  check?: string;
}
const TABLE = table as { general: Rule[]; countries: Record<string, Rule[]> };

/** Arabic-Indic, Persian, Devanagari and full-width digits, one character for one. */
export const plainDigits = (text: string) =>
  text.replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\uff10-\uff19]/g, (c) => {
    const code = c.charCodeAt(0);
    const zero = code >= 0xff10 ? 0xff10 : code >= 0x0966 ? 0x0966 : code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - zero);
  });

const digits = (value: string) => value.replace(/[^0-9]/g, "");
const weighted = (value: string, weights: number[]) => weights.reduce((sum, w, i) => sum + w * Number(value[i]), 0);

function luhn(value: string) {
  const total = [...digits(value)].reverse().reduce((sum, d, i) => {
    const n = Number(d) * (1 + (i % 2));
    return sum + (n > 9 ? n - 9 : n);
  }, 0);
  return total % 10 === 0;
}

function iban(value: string) {
  const text = value.replace(/ /g, "");
  if (text.length < 15 || text.length > 34) return false;
  let rest = 0;
  for (const c of text.slice(4) + text.slice(0, 4)) for (const d of String(parseInt(c, 36))) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1;
}

const D5 = ["0123456789", "1234067895", "2340178956", "3401289567", "4012395678", "5987604321", "6598710432", "7659821043", "8765932104", "9876543210"];
const P8 = ["0123456789", "1576283094", "5803796142", "8916043527", "9453126870", "4286573901", "2793806415", "7046913258"];

const CHECKS: Record<string, (value: string) => boolean> = {
  iban,
  card: (v) => digits(v).length >= 13 && digits(v).length <= 19 && "23456".includes(digits(v)[0]!) && luhn(v),
  luhn,
  eg: (v) => {
    const [month, day, governorate] = [v.slice(3, 5), v.slice(5, 7), v.slice(7, 9)].map(Number) as [number, number, number];
    return month >= 1 && month <= 12 && day >= 1 && day <= 31 && ((governorate >= 1 && governorate <= 35) || governorate === 88);
  },
  nhs: (v) => {
    const d = digits(v);
    const check = 11 - (weighted(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]) % 11);
    return Number(d[9]) === (check === 11 ? 0 : check);
  },
  dni: (v) => {
    const text = v.replace(/-/g, "");
    const number = text.slice(0, -1).replace("X", "0").replace("Y", "1").replace("Z", "2");
    return "TRWAGMYFPDXBNJZSQVHLCKE"[Number(number) % 23] === text.at(-1);
  },
  cpf: (v) => {
    const d = digits(v);
    for (const size of [9, 10]) {
      const sum = weighted(d, Array.from({ length: size }, (_, i) => size + 1 - i));
      if (Number(d[size]) !== ((sum * 10) % 11) % 10) return false;
    }
    return new Set(d).size > 1;
  },
  verhoeff: (v) => [...digits(v)].reverse().reduce((state, d, i) => Number(D5[state]![Number(P8[i % 8]![Number(d)])]), 0) === 0,
  cn: (v) => "10X98765432"[weighted(v, [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]) % 11] === v[17]!.toUpperCase(),
  bsn: (v) => weighted(v, [9, 8, 7, 6, 5, 4, 3, 2, -1]) % 11 === 0,
  pesel: (v) => weighted(v, [1, 3, 7, 9, 1, 3, 7, 9, 1, 3, 1]) % 10 === 0,
  tr: (v) => {
    const d = [...v].map(Number);
    const at = (from: number, to: number) => d.slice(from, to).filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0);
    const tenth = (((at(0, 9) * 7 - at(1, 8)) % 10) + 10) % 10;
    return d[9] === tenth && d[10] === d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  },
};

const compiled = new Map<Rule, RegExp>();
function expression(rule: Rule) {
  let found = compiled.get(rule);
  if (!found) {
    found = new RegExp(rule.re, `dgu${rule.flags ?? ""}`);
    compiled.set(rule, found);
  }
  return found;
}

export function find(text: string, country?: string): Span[] {
  const plain = plainDigits(text);
  const out: Span[] = [];
  for (const rule of [...(TABLE.countries[country ?? ""] ?? []), ...TABLE.general]) {
    const check = rule.check ? CHECKS[rule.check] : undefined;
    for (const match of plain.matchAll(expression(rule))) {
      const group = rule.group ?? 0;
      const at = match.indices?.[group];
      if (!at || (check && !check(match[group]!))) continue;
      const [start, end] = at;
      if (!out.some((s) => start < s.end && s.start < end)) out.push({ start, end, label: rule.label as Label, score: 1 });
    }
  }
  return merge(out);
}
