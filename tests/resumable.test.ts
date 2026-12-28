import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chunkSize, saveModel } from "../src/resumable";
const url = "https://example.org/yi/ai/model.onnx";
const model = new Uint8Array(chunkSize + 12).fill(19);
const hash = (data: Uint8Array) =>
  createHash("sha256").update(data).digest("hex");
const hashes = [hash(model.slice(0, chunkSize)), hash(model.slice(chunkSize))];
function fixture() {
  const entries = new Map<string, Response>();
  const cache = {
    match: async (key: string) => entries.get(key)?.clone(),
    put: async (key: string, r: Response) => entries.set(key, r),
    delete: async (key: string) => entries.delete(key),
  } as unknown as Cache;
  return {
    entries,
    run: () => saveModel(cache, url, model.length, hashes, () => {}),
  };
}
test("a Range request answered with 200 safely replaces the partial model", async (t) => {
  const { entries, run } = fixture();
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
    if (++requests === 1) return new Response(model.slice(0, -1));
    assert.equal(
      new Headers(init.headers).get("Range"),
      "bytes=" + chunkSize + "-",
    );
    return new Response(model);
  });
  await assert.rejects(run(), /不完整/);
  assert.equal(entries.size, 1);
  assert.ok(!entries.has(url));
  await run();
  assert.equal(entries.size, 1);
  assert.equal(
    hash(new Uint8Array(await entries.get(url)!.arrayBuffer())),
    hash(model),
  );
});
test("bad data and mismatched range never reach the runtime cache", async (t) => {
  const { entries, run } = fixture();
  const corrupt = model.slice();
  corrupt[chunkSize]++;
  const replies = [
    new Response(corrupt),
    new Response(model.slice(chunkSize), {
      status: 206,
      headers: { "Content-Range": "bytes 0-11/12" },
    }),
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift());
  await assert.rejects(run(), /校验失败/);
  await assert.rejects(run(), /范围不匹配/);
  assert.ok(!entries.has(url));
  assert.equal(entries.size, 1);
});
