/**
 * What changed between the medicines taken before and the ones on the new paper. Medicines are
 * matched by ingredient, so a brand name and its generic name count as the same one.
 */
import { drugsIn } from "./drugs";
import { type Medicine, readLine } from "./medicines";

export interface Changes {
  started: Medicine[];
  stopped: Medicine[];
  changed: { was: Medicine; now: Medicine }[];
  /** The same ingredient written two ways: both boxes may be at home. */
  renamed: { was: Medicine; now: Medicine }[];
}

/** A list of one's own medicines may give only names. */
function named(line: string): Medicine | null {
  const drugs = drugsIn(line);
  return drugs.length ? { line: line.trim(), name: drugs.map((d) => d.written).join(" + "), drugs, times: [], asNeeded: false } : null;
}

export const listed = (text: string): Medicine[] => text.split("\n").flatMap((line) => readLine(line) ?? named(line) ?? []);

const key = (m: Medicine) => (m.drugs.length ? m.drugs.map((d) => d.ingredient).sort().join("+") : m.name.toLowerCase());
const dose = (m: Medicine) => (m.milligrams === undefined ? undefined : m.milligrams * (m.amount ?? 1));
const rate = (m: Medicine) => (m.everyDays ? 1 / m.everyDays : m.perDay);
/** Only what both papers say can differ. */
const differs = (a: number | undefined, b: number | undefined) => a !== undefined && b !== undefined && a !== b;

export function compare(before: Medicine[], after: Medicine[]): Changes {
  const old = new Map(before.map((m) => [key(m), m]));
  const out: Changes = { started: [], stopped: [], changed: [], renamed: [] };
  for (const now of after) {
    const was = old.get(key(now));
    if (!was) {
      out.started.push(now);
      continue;
    }
    if (differs(dose(was), dose(now)) || differs(rate(was), rate(now))) out.changed.push({ was, now });
    if (was.name.toLowerCase() !== now.name.toLowerCase()) out.renamed.push({ was, now });
  }
  const kept = new Set(after.map(key));
  out.stopped = before.filter((m) => !kept.has(key(m)));
  return out;
}
