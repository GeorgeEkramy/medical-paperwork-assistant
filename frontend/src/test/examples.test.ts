/** The "Try an example" texts, in every language, must be understood by the readers. */
import { describe, expect, it } from "vitest";
import { readBill, refusalsIn } from "../lib/explain/bill";
import { explain } from "../lib/explain/document";
import { EXAMPLE as BILL } from "../pages/Bill";
import { EXAMPLE as PAPER } from "../pages/Explain";

const locales = import.meta.glob<Record<string, string>>("../i18n/locales/*.json", { eager: true, import: "default" });
const all = [["en", null] as const, ...Object.entries(locales).map(([path, words]) => [path.slice(-7, -5), words] as const)];

describe.each(all)("examples in %s", (_code, words) => {
  it("reads the discharge paper", () => {
    const found = explain(words ? words[PAPER]! : PAPER);
    expect(found.medicines.map((m) => [m.drugs[0]?.ingredient, m.perDay, m.days, m.everyHours, m.asNeeded])).toEqual([
      ["amoxicillin", 3, 7, undefined, false],
      ["lisinopril", 1, undefined, undefined, false],
      ["paracetamol", 4, undefined, 6, true],
      ["ibuprofen", 2, undefined, undefined, false],
    ]);
    expect(found.medicines[1]!.times).toEqual(["morning"]);
    expect(found.medicines[3]!.food).toBe("after");
    expect(found.appointments.map((a) => a.inDays)).toEqual([14]);
    expect(found.warnings).toHaveLength(1);
    expect(found.unexplained).toEqual([]);
  });

  it("checks the bill", () => {
    const text = words ? words[BILL]! : BILL;
    const bill = readBill(text);
    expect(bill.lines).toHaveLength(5);
    expect(bill.total).toBe(385);
    expect(bill.lines.filter((l) => !l.explanation)).toHaveLength(1); // only "miscellaneous"
    expect(bill.problems).toHaveLength(4);
    expect(refusalsIn(text).map((r) => r.id)).toEqual(["authorisation"]);
  });
});
