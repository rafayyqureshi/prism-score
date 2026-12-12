const Core = (() => {
  function trace(data) {
    const light = (i, r) => {
      let p = 4 * (i + 48 * r);
      return 0.3 * data[p] + 0.6 * data[p + 1] + 0.1 * data[p + 2];
    };
    return Array.from({ length: 48 }, (_, i) => {
      let best = -1,
        row = 9;
      for (let j = 1; j < 18; j++) {
        let score =
          Math.abs(light(i, j) - light(i, j - 1)) + 0.12 * light(i, j);
        if (score > best) {
          best = score;
          row = j;
        }
      }
      let p = 4 * (i + 48 * row);
      return { row, tone: (data[p] - data[p + 2] + 255) / 510 };
    });
  }
  function synth(notes, ink, bpm, mode, rate) {
    const a = [
        [0, 3, 5, 7, 10],
        [0, 2, 4, 7, 9],
        [0, 2, 4, 6, 8, 10],
      ][mode],
      step = 15 / bpm,
      n = Math.round(rate * step * notes.length),
      result = new Float32Array(n);
    notes.forEach(({ row, tone }, i) => {
      const k = 17 - (ink.get(i) ?? row),
        freq = 110 * 2 ** (Math.floor(k / a.length) + a[k % a.length] / 12),
        start = Math.round(i * rate * step);
      for (let j = start; j < Math.min(n, start + step * rate * 3); j++) {
        const t = (j - start) / rate,
          p = 2 * Math.PI * t * freq;
        result[j] +=
          0.32 *
          (i % 4 ? 0.68 : 1) *
          Math.min(1, t * 200) *
          Math.exp(-t * 9) *
          Math.min(1, (n - j) / 200) *
          (Math.sin(p) +
            tone * 0.32 * Math.sin(2 * p) +
            0.11 * Math.cos(3 * p));
      }
    });
    return result;
  }
  return { trace, synth };
})();
if (typeof module !== "undefined") module.exports = Core;
