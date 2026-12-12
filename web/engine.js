/* All Lab coordinates use the sRGB reference white (D65). */
(function (root) {
  "use strict";
  const linear = Float64Array.from({ length: 256 }, (_, i) => {
    const v = i / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const transform = (v) =>
    v > 216 / 24389 ? Math.cbrt(v) : ((24389 / 27) * v + 16) / 116;
  const inverse = (v) => (v > 6 / 29 ? v ** 3 : (27 / 24389) * (116 * v - 16));
  const encode = (v) =>
    Math.round(
      255 *
        Math.max(
          0,
          Math.min(
            1,
            v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055,
          ),
        ),
    );
  function writeLab(r, g, b, out, i) {
    r = linear[r];
    g = linear[g];
    b = linear[b];
    const x = transform(
      (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047,
    );
    const y = transform(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
    const z = transform(
      (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883,
    );
    out[i] = 116 * y - 16;
    out[i + 1] = 500 * (x - y);
    out[i + 2] = 200 * (y - z);
  }
  function lab(r, g, b) {
    const p = [];
    writeLab(r, g, b, p, 0);
    return p;
  }
  function rgb(L, a, b) {
    const fy = (L + 16) / 116;
    const x = 0.95047 * inverse(fy + a / 500);
    const y = inverse(fy);
    const z = 1.08883 * inverse(fy - b / 200);
    return [
      encode(3.2404542 * x - 1.5371385 * y - 0.4985314 * z),
      encode(-0.969266 * x + 1.8760108 * y + 0.041556 * z),
      encode(0.0556434 * x - 0.2040259 * y + 1.0572252 * z),
    ];
  }
  function generator(seed) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }
  function squared(a, i, b, j) {
    const x = a[i] - b[j],
      y = a[i + 1] - b[j + 1],
      z = a[i + 2] - b[j + 2];
    return x * x + y * y + z * z;
  }
  function closest(data, i, centers) {
    let best = Infinity,
      pick = 0;
    for (let j = 0; j < centers.length; j += 3) {
      const d = squared(data, i, centers, j);
      if (d < best) {
        best = d;
        pick = j;
      }
    }
    return pick;
  }
  function stratify(rgba, budget, space, random) {
    const n = rgba.length / 4,
      m = Math.min(n, budget);
    const data = new Float64Array(m * 3);
    for (let i = 0; i < m; i++) {
      const j = 4 * (m === n ? i : Math.floor(((i + random()) * n) / m));
      const r = rgba[j],
        g = rgba[j + 1],
        b = rgba[j + 2];
      if (space === "lab") writeLab(r, g, b, data, i * 3);
      else {
        data[i * 3] = r;
        data[i * 3 + 1] = g;
        data[i * 3 + 2] = b;
      }
    }
    return data;
  }
  // D² sampling distributes initial centers across separated color modes.
  function plusPlus(data, k, random) {
    const n = data.length / 3;
    const centers = [];
    const distances = new Float64Array(n).fill(Infinity);
    let pick = Math.floor(n * random());
    for (let c = 0; c < k; c++) {
      const j = 3 * pick;
      centers.push(data[j], data[j + 1], data[j + 2]);
      let total = 0;
      for (let i = 0; i < n; i++) {
        distances[i] = Math.min(
          distances[i],
          squared(data, 3 * i, centers, c * 3),
        );
        total += distances[i];
      }
      if (total <= 1e-15) break;
      let threshold = random() * total;
      pick = 0;
      while (pick < n - 1 && (threshold -= distances[pick]) >= 0) pick++;
    }
    return new Float64Array(centers);
  }
  function fit(data, k, limit, random) {
    const centers = plusPlus(data, k, random);
    const sums = new Float64Array(centers.length);
    const counts = new Uint32Array(centers.length / 3);
    const history = [];
    let converged = false;
    for (let pass = 0; pass < limit; pass++) {
      counts.fill(0);
      sums.fill(0);
      let loss = 0;
      for (let i = 0; i < data.length; i += 3) {
        const j = closest(data, i, centers);
        loss += squared(data, i, centers, j);
        sums[j] += data[i];
        sums[j + 1] += data[i + 1];
        sums[j + 2] += data[i + 2];
        counts[j / 3]++;
      }
      history.push(Math.sqrt(loss / (data.length / 3)));
      let shift = 0;
      for (let j = 0; j < centers.length; j += 3) {
        const count = counts[j / 3];
        if (!count) continue;
        for (let t = j; t < j + 3; t++) sums[t] /= count;
        shift = Math.max(shift, squared(centers, j, sums, j));
        for (let t = j; t < j + 3; t++) centers[t] = sums[t];
      }
      if (shift < 0.0001) {
        converged = true;
        break;
      }
    }
    return { centers, history, converged };
  }
  function storage(n, k) {
    const bits = Math.max(1, Math.ceil(Math.log2(k)));
    const indexed = Math.ceil((n * bits) / 8) + 3 * k;
    return { bits, indexed, raw: 3 * n, factor: (3 * n) / indexed };
  }
  function quantize(
    rgba,
    { k = 8, limit = 16, space = "lab", seed = 42 } = {},
  ) {
    if (!rgba || !rgba.length || rgba.length % 4)
      throw Error("Expected RGBA pixels.");
    if (
      !Number.isInteger(k) ||
      k < 2 ||
      k > 32 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 64 ||
      !Number.isInteger(seed) ||
      !["lab", "rgb"].includes(space)
    )
      throw Error("Invalid clustering settings.");
    const random = generator(seed);
    const data = stratify(rgba, 24576, space, random);
    const { centers, history, converged } = fit(data, k, limit, random);
    const palette = [];
    for (let i = 0; i < centers.length; i += 3) {
      const [r, g, b] = centers.subarray(i, i + 3);
      const color = space === "lab" ? rgb(r, g, b) : [r, g, b].map(Math.round);
      const hex =
        "#" +
        color
          .map((n) => n.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase();
      if (!palette.some((p) => p.hex === hex))
        palette.push({ id: palette.length, hex, color, count: 0 });
    }
    const n = rgba.length / 4;
    const result = new Uint8ClampedArray(rgba.length);
    const indices = new Uint8Array(n);
    const labCenters = new Float64Array(
      palette.flatMap((p) => lab(...p.color)),
    );
    const encoded = new Float64Array(palette.flatMap((p) => p.color));
    const labPixel = new Float64Array(3);
    let delta = 0;
    // Measure against the actually representable, rounded output swatches.
    for (let i = 0; i < n; i++) {
      const t = i * 4;
      writeLab(rgba[t], rgba[t + 1], rgba[t + 2], labPixel, 0);
      const j =
        space === "lab"
          ? closest(labPixel, 0, labCenters)
          : closest(rgba, t, encoded);
      const id = j / 3;
      indices[i] = id;
      palette[id].count++;
      delta += Math.sqrt(squared(labPixel, 0, labCenters, j));
      result[t] = encoded[j];
      result[t + 1] = encoded[j + 1];
      result[t + 2] = encoded[j + 2];
      result[t + 3] = 255;
    }
    const used = palette
      .filter((p) => p.count)
      .sort((a, b) => b.count - a.count);
    return {
      result,
      indices,
      palette: used,
      history,
      converged,
      samples: data.length / 3,
      delta: delta / n,
      storage: storage(n, used.length),
    };
  }
  const api = { lab, rgb, quantize, storage, generator };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LenshiftEngine = api;
})(globalThis);
