import { describe, expect, it, vi } from "vitest";
import { readBill } from "../lib/explain/bill";
import { explain } from "../lib/explain/document";
import { questions } from "../lib/explain/questions";
import { readDocument } from "../lib/files";
import { letter } from "../lib/letter";
import { joinChinese, readImages } from "../lib/ocr";

vi.mock("../lib/ocr", async (original) => ({ ...(await original<typeof import("../lib/ocr")>()), readImages: vi.fn() }));

describe("photos", () => {
  it("are read by looking at them, and marked as such", async () => {
    vi.mocked(readImages).mockResolvedValueOnce("Paracetamol 500 mg");
    const photo = new File(["x"], "paper.jpg", { type: "image/jpeg" });
    expect(await readDocument(photo, "ar")).toEqual({ text: "Paracetamol 500 mg", seen: true });
    expect(vi.mocked(readImages).mock.calls[0]![1]).toBe("ar");
  });

  it("with nothing to read say so, and text files are not looked at", async () => {
    vi.mocked(readImages).mockResolvedValueOnce("  ");
    await expect(readDocument(new File(["x"], "blank.png", { type: "image/png" }))).rejects.toThrow("No text was found");
    expect(await readDocument(new File(["hello"], "note.txt", { type: "text/plain" }))).toEqual({ text: "hello", seen: false });
  });

  it("close up the spaces put between Chinese characters only", () => {
    expect(joinChinese("阿 司 匹 林 100 mg 每 日 一 次")).toBe("阿司匹林 100 mg 每日一次");
    expect(joinChinese("two words")).toBe("two words");
  });
});

describe("questions for the doctor", () => {
  const asked = (text: string) => questions(explain(text)).map((q) => q.message);

  it("ask what the paper does not say", () => {
    const all = asked("Zorvex 10 mg once daily");
    expect(all).toContain("What is {name} for?");
    expect(all).toContain("For how many days should I take {name}?");
    expect(all).toContain("Which signs mean I should get help at once?");
  });

  it("do not ask what it does say", () => {
    const some = asked("Amoxicillin 500 mg three times a day for 7 days\nFollow up in 2 weeks.\nReturn if you have fever above 38.5.");
    expect(some).not.toContain("For how many days should I take {name}?");
    expect(some).not.toContain("Which signs mean I should get help at once?");
    expect(some).not.toContain("When should my next visit be?");
  });

  it("are none without medicines", () => expect(asked("Rest well.")).toEqual([]));
});

it("puts the request for help in the letter only when asked for", () => {
  const bill = readBill("Room,1,100.00,100.00");
  expect(letter(bill, [])).not.toContain("financial help");
  expect(letter(bill, [], true)).toContain("financial help");
});
