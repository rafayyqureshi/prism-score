const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const vm = require("node:vm");
const { lab, rgb, quantize, storage, generator } = require("../web/engine.js");
const rgba = (colors) =>
  Uint8ClampedArray.from(colors.flatMap((c) => [...c, 255]));
const close = (a, b, e = 1e-7) =>
  assert.ok(Math.abs(a - b) < e, a + " and " + b + " differ");
const red = [255, 0, 0],
  blue = [0, 0, 255],
  white = [255, 255, 255],
  black = [0, 0, 0];
const distance = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
function target(n = 1200) {
  const next = generator(229);
  return rgba(
    Array.from({ length: n }, (_, i) => [
      Math.floor(next() * 256),
      i % 224,
      Math.floor(next() ** 2 * 256),
    ]),
  );
}
test("D65 Lab reproduces primary and neutral reference points", () => {
  const fixtures = [
    [black, [0, 0, 0]],
    [white, [100, 0, 0]],
    [red, [53.2408, 80.0925, 67.2032]],
    [blue, [32.297, 79.1875, -107.8602]],
  ];
  for (const [color, expected] of fixtures) {
    close(distance(lab(...color), expected), 0, 0.001);
  }
});
test("sRGB grid round-trips through D65 Lab, including near black", () => {
  const xs = [0, 1, 8, 10, 11, 13, 52, 100, 136, 231, 254, 255];
  for (const r of xs)
    for (const g of xs)
      for (const b of xs) {
        assert.deepEqual(rgb(...lab(r, g, b)), [r, g, b]);
      }
});
test("a uniform input uses one exact center and finishes after one pass", () => {
  const pixels = rgba(Array(395).fill([120, 190, 50]));
  const result = quantize(pixels, { k: 12 });
  assert.deepEqual(result.result, pixels);
  assert.equal(result.palette.length, 1);
  assert.equal(result.palette[0].count, 395);
  assert.equal(result.history.length, 1);
  assert.equal(result.converged, true);
  close(result.delta, 0);
});
test("a source with fewer colors than requested retains all exact RGB triples", () => {
  const pixels = rgba([blue, blue, blue, red, white, red]);
  const result = quantize(pixels, { k: 16 });
  assert.deepEqual(result.result, pixels);
  assert.deepEqual(
    result.palette.map((c) => [c.hex, c.count]),
    [
      ["#0000FF", 3],
      ["#FF0000", 2],
      ["#FFFFFF", 1],
    ],
  );
  assert.deepEqual(
    [...result.indices].map(
      (id) => result.palette.find((c) => c.id === id).color,
    ),
    [blue, blue, blue, red, white, red],
  );
});
test("same seed reproduces the fit after stratifying a large input", () => {
  const pixels = target(36001);
  const copy = pixels.slice();
  const a = quantize(pixels, { seed: 13, k: 8 });
  const b = quantize(pixels, { seed: 13, k: 8 });
  const c = quantize(pixels, { seed: 99, k: 8 });
  assert.equal(a.samples, 24576);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.history, c.history);
  assert.deepEqual(pixels, copy);
  assert.equal(
    a.palette.reduce((n, p) => n + p.count, 0),
    36001,
  );
});
for (const space of ["lab", "rgb"]) {
  test(
    space +
      " assignments minimize distance to exported palette and give the reported average error",
    () => {
      const pixels = target();
      const q = quantize(pixels, { k: 6, space, seed: 3 });
      const counts = {};
      const vector = (color) => (space === "lab" ? lab(...color) : color);
      let sum = 0;
      for (let t = 0; t < pixels.length; t += 4) {
        const original = Array.from(pixels.slice(t, t + 3));
        const swatch = Array.from(q.result.slice(t, t + 3));
        const id = q.indices[t / 4];
        counts[id] = (counts[id] || 0) + 1;
        assert.equal(q.result[t + 3], 255);
        assert.deepEqual(swatch, q.palette.find((p) => p.id === id).color);
        const nearest = Math.min(
          ...q.palette.map((p) => distance(vector(original), vector(p.color))),
        );
        close(distance(vector(original), vector(swatch)), nearest);
        sum += distance(lab(...original), lab(...swatch));
      }
      for (const p of q.palette) assert.equal(counts[p.id], p.count);
      close(q.delta, sum / q.indices.length);
    },
  );
  test(
    space + " Lloyd iterations never increase training RMS and respect the cap",
    () => {
      const pixels = target(4700);
      for (const k of [2, 3, 8, 16]) {
        const q = quantize(pixels, { k, space, limit: 11 });
        assert.ok(q.history.length <= 11 && q.history.length > 0);
        for (let i = 1; i < q.history.length; i++)
          assert.ok(q.history[i] <= q.history[i - 1] + 1e-8);
        assert.equal(
          quantize(pixels, { k, space, limit: 1 }).history.length,
          1,
        );
      }
    },
  );
}
test("raw estimate includes packed non-byte-aligned indices and 24-bit swatches", () => {
  assert.deepEqual(storage(9, 5), {
    bits: 3,
    indexed: 19,
    raw: 27,
    factor: 27 / 19,
  });
  assert.deepEqual(storage(8, 1), { bits: 1, indexed: 4, raw: 24, factor: 6 });
});
test("malformed pixel buffers and out-of-domain settings fail before fitting", () => {
  assert.throws(() => quantize([]), /RGBA/);
  assert.throws(() => quantize([255, 255, 255]), /RGBA/);
  for (const config of [
    { k: 0 },
    { k: 2.2 },
    { limit: 0 },
    { seed: NaN },
    { space: "unknown" },
  ]) {
    assert.throws(() => quantize(rgba([white, blue]), config), /settings/);
  }
});
test("worker entry point returns transferable buffers identical to synchronous processing", () => {
  const source = (name) =>
    readFileSync(resolve(__dirname, "../web", name), "utf8");
  let answer, transfer;
  const context = vm.createContext({
    postMessage: (data, buffers) => {
      answer = data;
      transfer = buffers;
    },
    importScripts: (name) => vm.runInContext(source(name), context),
  });
  vm.runInContext(source("worker.js"), context);
  const pixels = target(217),
    config = { seed: 0, k: 9, space: "lab" };
  context.onmessage({ data: { pixels, config } });
  const result = quantize(pixels, config);
  assert.deepEqual([...answer.result], [...result.result]);
  assert.deepEqual([...answer.indices], [...result.indices]);
  assert.equal(transfer[0], answer.result.buffer);
  assert.equal(transfer[1], answer.indices.buffer);
  context.onmessage({ data: { pixels, config: { k: 0 } } });
  assert.match(answer.error, /settings/);
});
test("seeded 36,001-pixel validation benchmark reproduces guide measurements", () => {
  const input = target(36001);
  const table = [
    ["lab", 39.075522, 24.839264, 23.491389],
    ["rgb", 84.042648, 61.000388, 27.814731],
  ];
  for (const [space, start, end, error] of table) {
    const q = quantize(input, { seed: 13, k: 8, limit: 16, space });
    close(q.history[0], start, 1e-5);
    close(q.history.at(-1), end, 1e-5);
    close(q.delta, error, 1e-5);
    assert.equal(q.storage.indexed, 13525);
    assert.equal(q.storage.raw, 108003);
  }
});
