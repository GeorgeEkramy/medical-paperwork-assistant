import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import App from "../App";
import { Toaster } from "../components/feedback";
import { AuthProvider } from "../lib/auth";
import { findDetails } from "../lib/deid/engine";
import { forget } from "../lib/handoff";

// A worker and a model do not run in the test browser: stand in for the finder.
vi.mock("../lib/deid/engine", () => ({
  tidy: (text: string) => text,
  loadModel: vi.fn(async () => ({})),
  findDetails: vi.fn(async (text: string) => {
    const at = text.indexOf("Sarah Johnson");
    return [{ start: at, end: at + "Sarah Johnson".length, label: "NAME", score: 0.6 }];
  }),
}));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
type Sent = { url: string; method: string; body: unknown };

/** A server that knows the given answers, keyed by the end of the address; everything sent is kept. */
function server(answers: Record<string, unknown>, username = "mona") {
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
    sent.push({ url, method: init?.method ?? "GET", body });
    if (url.endsWith("/auth/refresh")) return username ? json({ access_token: "t", username, role: "member" }) : json({}, 401);
    const found = Object.entries(answers).find(([end]) => url.split("?")[0]!.endsWith(end));
    return found ? json(found[1]) : json({ message: "That could not be found. It may have been removed." }, 404);
  }));
  return sent;
}

function renderApp(path: string) {
  forget();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
          <Toaster />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Rules a browser without layout can judge; contrast and size are fixed by the styles. */
async function problems() {
  const found = await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return found.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

const output = () => screen.getByRole("region", { name: "Text to share" });

describe("hiding details", () => {
  it("works without an account, sends nothing, and lets the person overrule it", async () => {
    const sent = server({}, "");
    renderApp("/");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Try an example" }));
    await user.click(screen.getByRole("button", { name: "Hide details" }));

    expect(await screen.findByText(/Name: 1/)).toBeInTheDocument();
    expect(output()).toHaveTextContent("Patient: [Name]");
    const mark = screen.getByRole("button", { name: /Sarah Johnson/ });
    await user.click(mark);
    expect(output()).toHaveTextContent("Patient: Sarah Johnson");
    await user.click(mark);

    await user.type(screen.getByLabelText("Missed something? Type it as written"), "maple street");
    await user.selectOptions(screen.getByLabelText("Kind"), "ADDRESS");
    await user.click(screen.getByRole("button", { name: "Hide it too" }));
    expect(output()).toHaveTextContent("Address: 42 [Address]");
    expect(sent.filter((s) => s.method === "POST" && !s.url.includes("/auth/"))).toEqual([]);
    expect(await problems()).toEqual([]);
  });

  it("saves only what is shown with details hidden", async () => {
    const sent = server({ "/documents": { id: 1, title: "Note", kind: "note", text: "", created_at: "2026-05-01T10:00:00Z" } });
    renderApp("/");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Try an example" }));
    await user.click(screen.getByRole("button", { name: "Hide details" }));
    await user.type(await screen.findByLabelText("Title"), "Note");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    const saved = sent.find((s) => s.url.endsWith("/documents"))!.body as { text: string; confirmed: boolean };
    expect(saved.text).not.toContain("Sarah Johnson");
    expect(saved.confirmed).toBe(false);
  });

  it("says in plain words when the model cannot run", async () => {
    server({}, "");
    vi.mocked(findDetails).mockRejectedValueOnce(new Error("wasm exploded"));
    renderApp("/");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Try an example" }));
    await user.click(screen.getByRole("button", { name: "Hide details" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.queryByText(/wasm/)).not.toBeInTheDocument();
  });
});

describe("explaining and checking", () => {
  it("turns a discharge paper into a day, medicines and dates, then hands nothing to the server", async () => {
    const sent = server({}, "");
    renderApp("/explain");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Try an example" }));
    const day = screen.getByLabelText("Date you start");
    await user.clear(day);
    await user.type(day, "2026-03-30");
    await user.click(screen.getByRole("button", { name: "Explain" }));

    expect(screen.getByRole("table", { name: "Your day" })).toHaveTextContent("Amoxicillin 500 mg");
    expect(screen.getByText("Around 13 Apr 2026")).toBeInTheDocument();
    expect(screen.getByText(/An anti-inflammatory painkiller can strain the kidneys/)).toBeInTheDocument();
    expect(screen.getByText("high blood pressure")).toBeInTheDocument();
    expect(sent.every((s) => s.url.includes("/auth/"))).toBe(true);
    expect(await problems()).toEqual([]);
  });

  it("finds what to question on a bill and drafts the letter", async () => {
    server({}, "");
    renderApp("/bill");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Try an example" }));
    await user.click(screen.getByRole("button", { name: "Check the bill" }));

    expect(screen.getByText("Why it was refused: Approval was needed first")).toBeInTheDocument();
    expect(screen.getByText("Complete blood count is charged 2 times. Check that it was done that many times.", { selector: "p" })).toBeInTheDocument();
    expect((screen.getByRole("textbox", { name: "Your letter" }) as HTMLTextAreaElement).value).toContain("The lines add up to 435, but the total says 385.");
    expect(await problems()).toEqual([]);
  });
});

const SUMMARY = { id: 3, title: "Ward round", kind: "discharge", created_at: "2026-05-01T10:00:00Z" };
const MEASURE = { documents: 100, recall: 0.98, precision: 0.9, f2: 0.96, documents_fully_hidden: 0.8, recall_by_label: { NAME: 0.99 } };
const REPORT = { all: MEASURE, by_language: { ar: MEASURE }, by_source: { generated: MEASURE } };
const BOTH = { balanced: REPORT, strict: REPORT };

describe("kept documents and the rest", () => {
  it("opens a kept document and passes it on to be explained", async () => {
    server({ "/documents": { items: [SUMMARY], total: 1 }, "/documents/3": { ...SUMMARY, text: "Amlodipine 5 mg once daily" } });
    renderApp("/saved");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Ward round/ }));
    expect(await screen.findByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(await problems()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Explain it" }));
    expect(await screen.findByLabelText("Your prescription or discharge paper")).toHaveValue("Amlodipine 5 mg once daily");
  });

  it("lets the demo read but not delete", async () => {
    server({ "/documents": { items: [SUMMARY], total: 1 }, "/documents/3": { ...SUMMARY, text: "x" } }, "demo-visitor");
    renderApp("/saved");
    await userEvent.setup().click(await screen.findByRole("button", { name: /Ward round/ }));
    await screen.findByRole("button", { name: "Explain it" });
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("asks for an account before showing documents", async () => {
    server({}, "");
    renderApp("/saved");
    expect(await screen.findByText("This page needs an account.")).toBeInTheDocument();
    await waitFor(async () => expect(await problems()).toEqual([]));
  });

  it.each([
    ["/about", "How good is it", { "/model": { deid: { results: { test: BOTH, taiwan: BOTH } } } }],
    ["/developers", "Hospital API", {}],
  ])("shows %s without an account", async (path, title, answers) => {
    server(answers, "");
    renderApp(path);
    expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    if (path === "/about") expect(await screen.findAllByText("Arabic")).not.toHaveLength(0);
    expect(await problems()).toEqual([]);
  });
});
