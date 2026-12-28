/// <reference lib="webworker" />
/** Runs the model away from the page, so that typing and scrolling stay smooth. Nothing is sent anywhere. */
import * as ort from "onnxruntime-web/wasm";
import { spans, windows } from "./decode";
import { BOS, EOS, Tokenizer } from "./tokenizer";

export interface Meta {
  threshold: number;
  thresholds: Record<"balanced" | "strict", number>;
  labels: string[];
  sha256: Record<string, string>;
  bytes: Record<string, number>;
}
export type Ask = { id: number } & ({ type: "load" } | { type: "find"; text: string; strictness: "balanced" | "strict" });

let ready: Promise<{ session: ort.InferenceSession; tokenizer: Tokenizer; meta: Meta }> | null = null;

// `size` is the file's own size: a server that compresses on the way does not say it.
async function fetched(url: string, size = 0, progress?: (share: number) => void): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`download ${response.status}`);
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let done = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    parts.push(next.value);
    done += next.value.length;
    if (size) progress?.(Math.min(done / size, 1));
  }
  const out = new Uint8Array(done);
  parts.reduce((at, part) => (out.set(part, at), at + part.length), 0);
  return out;
}

async function load(id: number) {
  const json = async <T>(url: string) => JSON.parse(new TextDecoder().decode(await fetched(url))) as T;
  const meta = await json<Meta>("/model/meta.json");
  const version = (name: string) => `/model/${name}?v=${meta.sha256[name]!.slice(0, 16)}`;
  const [vocab, bytes] = await Promise.all([
    json<[string, number][]>(version("vocab.json")),
    fetched(version("model.onnx"), meta.bytes["model.onnx"], (progress) => postMessage({ id, progress })),
  ]);
  // Several cores need cross-origin isolation, which the server's headers give.
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  return { session, tokenizer: new Tokenizer(vocab), meta };
}

function softmax(row: Float32Array) {
  const top = Math.max(...row);
  const exp = Array.from(row, (v) => Math.exp(v - top));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map((v) => v / sum);
}

async function find(text: string, strictness: "balanced" | "strict", id: number) {
  const { session, tokenizer, meta } = await ready!;
  const chars = [...text];
  const tokens = tokenizer.encode(chars);
  const rows: number[][] = [];
  for (const [start, stop] of windows(chars, tokens)) {
    const ids = BigInt64Array.from([BOS, ...tokens.slice(start, stop).map((t) => t.id), EOS], BigInt);
    const shape = [1, ids.length];
    const { logits } = await session.run({
      input_ids: new ort.Tensor("int64", ids, shape),
      attention_mask: new ort.Tensor("int64", new BigInt64Array(ids.length).fill(1n), shape),
    });
    const data = logits!.data as Float32Array;
    const width = data.length / ids.length;
    for (let i = 1; i < ids.length - 1; i++) rows.push(softmax(data.subarray(i * width, (i + 1) * width)));
    postMessage({ id, progress: stop / tokens.length });
  }
  return spans(chars, tokens, rows, meta.thresholds[strictness]);
}

addEventListener("message", async ({ data }: MessageEvent<Ask>) => {
  try {
    ready ??= load(data.id);
    if (data.type === "load") postMessage({ id: data.id, result: (await ready).meta });
    else postMessage({ id: data.id, result: await find(data.text, data.strictness, data.id) });
  } catch (error) {
    ready = null; // a lost connection must not stick: the next try starts again
    postMessage({ id: data.id, error: String(error) });
  }
});
