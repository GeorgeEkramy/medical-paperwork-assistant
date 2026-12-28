/** The page's way to the finder: the model in a worker, the exact rules beside it, one list of spans. */
import { msg } from "../../i18n";
import { AppError } from "../errors";
import { merge, type Span } from "./decode";
import { find as byRules } from "./rules";
import type { Ask, Meta } from "./worker";

export type Strictness = "balanced" | "strict";
type Progress = (share: number) => void;
type Reply = { id: number; result?: unknown; error?: string; progress?: number };

let worker: Worker | null = null;
let last = 0;
const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void; progress?: Progress }>();

const failed = () => new AppError(msg("The model could not be loaded or run on this device. Check your connection and try again."), {}, 0);

function ask<T>(question: Omit<Ask, "id"> & Record<string, unknown>, progress?: Progress): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const entry = waiting.get(data.id);
      if (!entry) return;
      if (data.progress !== undefined) return entry.progress?.(data.progress);
      waiting.delete(data.id);
      if (data.error) {
        console.error(data.error);
        entry.reject(failed());
      } else entry.resolve(data.result);
    };
    worker.onerror = () => {
      waiting.forEach((entry) => entry.reject(failed()));
      waiting.clear();
      worker?.terminate();
      worker = null;
    };
  }
  const id = ++last;
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve: resolve as (v: unknown) => void, reject, progress });
    worker!.postMessage({ ...question, id });
  });
}

export const loadModel = (progress?: Progress) => ask<Meta>({ type: "load" }, progress);

/** Code point positions from the model to the positions JavaScript strings use. */
export function toUtf16(text: string, spans: Span[]): Span[] {
  const at = [0];
  for (const char of text) at.push(at.at(-1)! + char.length);
  return spans.map((s) => ({ ...s, start: at[s.start]!, end: at[s.end]! }));
}

/** `text` must be in NFC form (see `tidy`), as positions refer to it. */
export async function findDetails(text: string, country: string | undefined, strictness: Strictness, progress?: Progress): Promise<Span[]> {
  const found = await ask<Span[]>({ type: "find", text, strictness }, progress);
  return merge([...toUtf16(text, found), ...byRules(text, country)]);
}

export const tidy = (text: string) => text.normalize("NFC").replace(/\r\n?/g, "\n");
