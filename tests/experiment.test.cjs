const test = require("node:test"),
  assert = require("node:assert/strict"),
  C = require("../web/core.js");
test("edge trace follows contrast", () => {
  let a = new Uint8Array(48 * 18 * 4);
  a.fill(255, 48 * 4 * 8);
  assert.ok(C.trace(a).every((n) => n.row === 8));
});
test("brush changes a bounded musical waveform", () => {
  let n = C.trace(new Uint8Array(48 * 18 * 4)),
    a = C.synth(n, new Map(), 120, 0, 22050);
  assert.equal(a.length, 132300);
  assert.ok(a.every((v) => Math.abs(v) < 1));
  assert.notDeepEqual(a, C.synth(n, new Map([[0, 5]]), 120, 0, 22050));
});
