import { describe, expect, it } from "vitest";
import { amountOf, readBill, refusalsIn } from "../lib/explain/bill";
import { calendar, explain } from "../lib/explain/document";
import { readLine, slots } from "../lib/explain/medicines";

describe("prescription lines", () => {
  it.each([
    ["Amoxicillin 500 mg 1 cap PO TID for 7 days", 3, 7, "capsule"],
    ["Augmentin 1 g قرص مرتين يومياً لمدة 5 أيام", 2, 5, "tablet"],
    ["Metformin 500 mg 1-0-1 zum Essen", 2, undefined, undefined],
    ["Paracetamol 1 g cada 8 horas durante 3 días", 3, 3, undefined],
    ["Amlodipine 5 mg une fois par jour le matin", 1, undefined, undefined],
    ["阿莫西林 500毫克 每日三次 共7天", 3, 7, undefined],
    ["Омепразол 20 мг 2 раза в день 14 дней", 2, 14, undefined],
    ["Atorvastatin 20 mg सोने से पहले", 1, undefined, undefined],
  ])("reads %s", (line, perDay, days, form) => {
    const found = readLine(line)!;
    expect(found.perDay).toBe(perDay);
    expect(found.days).toBe(days);
    if (form) expect(found.form).toBe(form);
    expect(found.drugs.length).toBe(1);
  });

  it("knows when and with what", () => {
    const found = readLine("Metformin 500 mg 1-0-1 nach dem Essen")!;
    expect(slots(found)).toEqual(["morning", "evening"]);
    expect(found.food).toBe("after");
    expect(readLine("Ibuprofen 400 mg PRN")!.asNeeded).toBe(true);
    expect(readLine("Alendronate 70 mg tablet once weekly")!.everyDays).toBe(7);
  });

  it("is not fooled by vital signs or ordinary sentences", () => {
    for (const line of ["BP 120/80, HR 72", "She was seen on the ward and felt better.", "Diagnosis: type 2 diabetes"]) expect(readLine(line)).toBeNull();
  });
});

describe("a discharge paper", () => {
  const paper = [
    "Discharge summary:",
    "Diagnosis: pneumonia, HTN.",
    "Warfarin 5 mg once daily",
    "Brufen 400 mg TID",
    "Panadol 1 g q4h",
    "Paracetamol 500 mg 1 tab QID",
    "Follow up with cardiology in 2 weeks.",
    "Return if fever above 38.5 or chest pain.",
    "Bananas were discussed at length.",
  ].join("\n");
  const found = explain(paper);

  it("sorts every line, leaving none out", () => {
    expect(found.medicines.map((m) => m.name)).toEqual(["Warfarin", "Brufen", "Panadol", "Paracetamol"]);
    expect(found.appointments).toEqual([{ line: "Follow up with cardiology in 2 weeks.", inDays: 14 }]);
    expect(found.warnings).toEqual(["Return if fever above 38.5 or chest pain."]);
    expect(found.unexplained).toEqual(["Bananas were discussed at length."]);
    expect(found.terms.map((t) => t.term)).toEqual(["pneumonia", "HTN"]);
  });

  it("raises the dangers", () => {
    const messages = found.concerns.map((c) => c.message).join(" | ");
    expect(messages).toContain("more than once");
    expect(messages).toContain("adds up to");
    expect(messages).toContain("bleeding");
    expect(found.concerns.find((c) => c.message.includes("adds up to"))!.values).toMatchObject({ daily: 8000 });
  });

  it("makes a calendar", () => {
    const ics = calendar(found, new Date(2027, 0, 1), { take: (n) => `Take ${n}`, visit: "Visit" });
    expect(ics).toContain("DTSTART:20270101T080000");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270115");
    expect(ics).toContain("SUMMARY:Take Warfarin 5 mg");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  });
});

describe("a bill", () => {
  it("reads numbers as each country writes them", () => {
    expect(["1,250.00", "1.250,00", "1 250", "45", "45,5", "1,250"].map(amountOf)).toEqual([1250, 1250, 1250, 45, 45.5, 1250]);
  });

  it("finds repeats and wrong sums", () => {
    const bill = readBill("Room and board,2,150.00,300.00\nComplete blood count,1,25.00,25.00\nComplete blood count,1,25.00,25.00\nChest X-ray,1,60.00,70.00\nMisc   $15.00\nTotal,,,385.00");
    expect(bill.lines).toHaveLength(5);
    expect(bill.total).toBe(385);
    expect(bill.sum).toBe(435);
    expect(bill.problems.map((p) => p.message)).toEqual([
      "{item}: {quantity} × {unit} is {right}, but the bill says {amount}.",
      "“{item}” does not say what was done. Ask for an itemised description.",
      "{item} is charged {count} times. Check that it was done that many times.",
      "The lines add up to {sum}, but the total says {total}.",
    ]);
    expect(bill.lines[0]!.explanation).toContain("bed");
  });

  it("reads free text with currency", () => {
    const bill = readBill("City Hospital, Cairo\nRoom, semi-private EGP 1,250.00\nالإجمالي 1250 جنيه");
    expect(bill.lines).toEqual([expect.objectContaining({ text: "Room, semi-private EGP", amount: 1250 })].map(() => expect.objectContaining({ amount: 1250 })));
    expect(bill.total).toBe(1250);
    expect(bill.problems).toEqual([]);
  });

  it("names why a claim was refused", () => {
    expect(refusalsIn("Denied: prior authorization was not obtained.").map((r) => r.id)).toEqual(["authorisation"]);
    expect(refusalsIn("Service not medically necessary and out of network").map((r) => r.id)).toEqual(["necessity", "network"]);
    expect(refusalsIn("Thank you for your visit")).toEqual([]);
  });
});

it("lets no line of the paper add a line to the calendar file", () => {
  const found = explain("Paracetamol 500 mg twice daily\rATTACH:http://example.org");
  const file = calendar(found, new Date(2026, 0, 1), { take: (name) => `Take ${name}`, visit: "Visit" });
  expect(file).not.toMatch(/^ATTACH/m);
});
