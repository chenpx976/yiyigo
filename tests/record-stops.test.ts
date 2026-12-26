import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSGF } from "../src/engine";
import { recordStops } from "../src/record-stops";
test("digest picks the capture over the preceding atari, preserving the record", () => {
  const kifu = parseSGF(
    "(;SZ[9];B[ee];W[de];B[aa];W[ed];B[ia];W[fe];B[cc];W[ef];B[hh])",
  );
  const original = structuredClone(kifu);
  assert.deepEqual(
    [...recordStops(kifu)],
    [
      [1, "开局"],
      [8, "提子"],
      [9, "收尾"],
    ],
  );
  assert.deepEqual(kifu, original);
});
test("digest supports setup stones, passes and empty records", () => {
  assert.deepEqual([...recordStops(parseSGF("(;SZ[9])"))], []);
  assert.deepEqual(
    [...recordStops(parseSGF("(;SZ[9]AB[ee]AW[de][ed][fe]PL[W];W[ef];B[])"))],
    [
      [1, "提子"],
      [2, "收尾"],
    ],
  );
});
