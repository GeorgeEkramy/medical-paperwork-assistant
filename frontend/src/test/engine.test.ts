import { expect, it, vi } from "vitest";

it("downloads the model once and tells everyone who asked how far it is", async () => {
  const asked: { id: number; type: string }[] = [];
  let reply: (message: { data: object }) => void = () => {};
  class FakeWorker {
    set onmessage(listener: typeof reply) {
      reply = listener;
    }
    postMessage(message: { id: number; type: string }) {
      asked.push(message);
    }
  }
  vi.stubGlobal("Worker", FakeWorker);
  const { loadModel } = await import("../lib/deid/engine");
  const early: number[] = [];
  const late: number[] = [];

  const first = loadModel((share) => early.push(share)); // typing starts it
  const second = loadModel((share) => late.push(share)); // then the button is pressed
  reply({ data: { id: asked[0]!.id, progress: 0.5 } });
  reply({ data: { id: asked[0]!.id, result: { threshold: 0.9 } } });

  await expect(Promise.all([first, second])).resolves.toHaveLength(2);
  expect(asked).toHaveLength(1);
  expect(early).toEqual([0.5]);
  expect(late).toEqual([0.5]);
  vi.unstubAllGlobals();
});
