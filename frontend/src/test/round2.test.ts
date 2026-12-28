import { describe, expect, it } from "vitest";
import { compare, listed } from "../lib/explain/compare";
import { adjust, split } from "../lib/words";

describe("what changed in the medicines", () => {
  const names = (list: { name: string }[]) => list.map((m) => m.name.toLowerCase());
  const changes = compare(
    listed("Lisinopril 10 mg once daily\nAtorvastatin 20 mg at night\nBrufen 400 mg twice daily\nAspirin"),
    listed("Lisinopril 20 mg once daily\nIbuprofen 400 mg twice daily\nAspirin 75 mg once daily\nAmoxicillin 500 mg three times a day"),
  );

  it("finds what is new, gone and changed", () => {
    expect(names(changes.started)).toEqual(["amoxicillin"]);
    expect(names(changes.stopped)).toEqual(["atorvastatin"]);
    expect(changes.changed.map((c) => c.now.name)).toEqual(["Lisinopril"]);
  });

  it("knows a brand and its ingredient are one medicine", () => {
    expect(changes.renamed.map((r) => [r.was.name, r.now.name])).toEqual([["Brufen", "Ibuprofen"]]);
  });

  it("does not call unsaid things changes", () => expect(names(changes.changed.map((c) => c.now))).not.toContain("aspirin"));
});

describe("own word lists", () => {
  const text = "Seen at Green Valley Clinic for Parkinson disease. green valley clinic again.";
  const found = [{ start: text.indexOf("Parkinson"), end: text.indexOf("Parkinson") + 9, label: "NAME" as const, score: 0.8 }];

  it("hides what is listed everywhere and leaves alone what is excused", () => {
    const spans = adjust(text, found, { hide: "Green Valley Clinic", keep: "parkinson" });
    expect(spans.map((s) => text.slice(s.start, s.end))).toEqual(["Green Valley Clinic", "green valley clinic"]);
  });

  it("takes commas of several scripts and ignores blanks", () => expect(split("a, b،c、 ,d")).toEqual(["a", "b", "c", "d"]));
  it("treats a word as text, not as a pattern", () => expect(adjust("a.b axb", [], { hide: "a.b", keep: "" })).toHaveLength(1));
});
