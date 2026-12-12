/* The demo is a deterministic synthetic color target, drawn at full resolution.
   Repeating silhouettes and gradients expose where palette boundaries appear. */
function makeSample(canvas, makeCanvas, seed = 907) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const W = (canvas.width = 1440),
    H = (canvas.height = 900);
  const rand = LenshiftEngine.generator(seed);
  const horizon = 538,
    sunX = 553,
    sunY = 316;
  const fill = (style, x, y, w, h) => {
    ctx.fillStyle = style;
    ctx.fillRect(x, y, w, h);
  };
  function stops(gradient, colors) {
    colors.forEach(([p, c]) => gradient.addColorStop(p, c));
    return gradient;
  }
  const gradient = (start, end, colors) =>
    stops(ctx.createLinearGradient(0, start, 0, end), colors);
  const glow = (x, y, r, colors) =>
    stops(ctx.createRadialGradient(x, y, 1, x, y, r), colors);
  const dot = (x, y, r, style) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const polygon = (points, color) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  // Each subdivision adds shorter, less pronounced changes to the ridge.
  function ridge(anchors, rough = 0.14) {
    const out = [];
    function segment(a, b) {
      const d = b[0] - a[0];
      if (d < 2.4) {
        out.push(a);
        return;
      }
      const mid = [
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2 + rough * (rand() - 0.5) * d ** 0.91 * 2,
      ];
      segment(a, mid);
      segment(mid, b);
    }
    for (let i = 1; i < anchors.length; i++)
      segment(anchors[i - 1], anchors[i]);
    out.push(anchors[anchors.length - 1]);
    return out;
  }
  function mountain(
    knots,
    top,
    bottom,
    start = 230,
    end = horizon,
    rough = 0.19,
  ) {
    const path = ridge(knots, rough);
    polygon(
      [...path, [path.at(-1)[0], horizon + 1], [path[0][0], horizon + 1]],
      gradient(start, end, [
        [0, top],
        [1, bottom],
      ]),
    );
    return path;
  }
  function fir(x, y, h, color) {
    const w = h * (0.105 + 0.07 * rand());
    ctx.fillStyle = color;
    ctx.fillRect(x - h * 0.009, y - h * 0.75, Math.max(1, h * 0.018), h * 0.77);
    for (const dir of [-1, 1]) {
      const path = [[x, y - h]];
      const l = 8 + Math.floor(h / 15);
      for (let j = 1; j <= l; j++) {
        const t = j / l,
          dx = w * t ** 0.82 * dir * (0.55 + 0.55 * rand());
        path.push(
          [x + 0.52 * dx, y - h + t * h * 0.87],
          [x + dx, y - h + t * h * 0.9 + h * 0.02 * rand()],
        );
        path.push([x + dx * 0.29, y - h + t * h * 0.865]);
      }
      path.push([x, y - h * 0.12]);
      polygon(path, color);
    }
  }
  function shore(knots, color, height, scale) {
    const path = ridge(knots, 0.08);
    polygon(
      [...path, [path.at(-1)[0], horizon + 1], [path[0][0], horizon + 1]],
      color,
    );
    path.forEach(([x, y], i) => {
      if (i % 2 || rand() < 0.14) return;
      const h = height * (0.16 + 0.86 * rand() ** 2) * Math.max(0.03, scale(x));
      fir(x, y + 1, h, color);
    });
  }
  fill(
    gradient(0, horizon, [
      [0, "#34385f"],
      [0.24, "#9c6994"],
      [0.48, "#ef797e"],
      [0.7, "#ffb276"],
      [1, "#ffe7a5"],
    ]),
    0,
    0,
    W,
    horizon,
  );
  fill(
    glow(sunX, sunY, 475, [
      [0, "#ffd576"],
      [0.33, "#ff94712e"],
      [1, "#ff765800"],
    ]),
    0,
    0,
    W,
    horizon,
  );
  for (let i = 0; i < 160; i++) {
    const x = rand() * W,
      y = rand() * 218;
    ctx.globalAlpha = (1 - y / 230) * rand() * 0.9;
    dot(x, y, 0.5 + rand() * 1.1, "#fff1d3");
  }
  ctx.globalAlpha = 1;
  dot(
    sunX,
    sunY,
    109,
    gradient(sunY - 108, sunY + 108, [
      [0, "#fffbdc"],
      [0.75, "#ffe096"],
      [1, "#ffc58b"],
    ]),
  );
  // Thin horizontal cirrus marks over the sun and more distant slopes.
  for (let i = 0; i < 67; i++) {
    const x = rand() * W,
      y = 66 + rand() * 336,
      w = 24 + rand() ** 2 * 360;
    const h = 2 + rand() * 7;
    ctx.globalAlpha = 0.07 + rand() * 0.28;
    const shapes = ridge(
      [
        [x - w * 0.43, y],
        [x, y - h],
        [x + w * 0.57, y],
      ],
      0.011,
    );
    polygon(shapes, y < 175 ? "#ffa38f" : "#ffd5a5");
  }
  ctx.globalAlpha = 1;
  mountain(
    [
      [0, 382],
      [142, 295],
      [312, 373],
      [409, 334],
      [475, 387],
      [602, 415],
      [750, 287],
      [803, 337],
      [845, 325],
      [955, 395],
      [1121, 290],
      [1298, 349],
      [1440, 243],
    ],
    "#d2657b",
    "#ffbd8a",
    280,
    horizon,
    0.21,
  );
  mountain(
    [
      [0, 231],
      [89, 272],
      [160, 230],
      [186, 250],
      [231, 215],
      [320, 341],
      [386, 358],
      [437, 401],
      [506, 387],
      [680, 480],
      [826, 494],
      [1077, 467],
      [1440, 388],
    ],
    "#69416a",
    "#e68478",
    225,
    horizon,
    0.18,
  );
  const major = [
    [548, 495],
    [711, 410],
    [783, 317],
    [825, 353],
    [910, 237],
    [944, 267],
    [1005, 175],
    [1039, 212],
    [1107, 124],
    [1139, 175],
    [1159, 159],
    [1216, 257],
    [1242, 243],
    [1343, 341],
    [1440, 287],
  ];
  const peak = mountain(major, "#392d59", "#b45474", 140, horizon, 0.24);
  // Angular sunlit facets extend from the snowy crest toward the lake.
  ctx.save();
  ctx.clip();
  for (let i = 0; i < peak.length - 20; ) {
    const span = 9 + Math.floor(rand() * 32);
    const a = peak[i],
      b = peak[Math.min(i + span, peak.length - 1)];
    const lit = b[1] < a[1];
    const final = [
      a[0] - 40 - rand() * 140,
      Math.max(a[1], b[1]) + 25 + rand() * 172,
    ];
    const edge = ridge(
      [
        [final[0], final[1]],
        [b[0], b[1]],
      ],
      0.09,
    );
    polygon(
      [...peak.slice(i, i + span), ...edge.reverse()],
      lit ? "#fc88768a" : "#40265762",
    );
    if (lit && b[1] < 330) {
      const cap = peak
        .slice(i, i + span)
        .map(([x, y]) => [x - rand() * 22, y + 6 + rand() * (348 - y) * 0.25]);
      polygon([...peak.slice(i, i + span), ...cap.reverse()], "#ffc68fbc");
    }
    i += span - 1;
  }
  ctx.restore();
  mountain(
    [
      [0, 445],
      [201, 463],
      [428, 413],
      [564, 466],
      [665, 446],
      [852, 489],
      [1062, 415],
      [1244, 450],
      [1440, 376],
    ],
    "#893c60",
    "#f79375",
    364,
    horizon,
    0.12,
  );
  shore(
    [
      [0, 317],
      [73, 355],
      [149, 341],
      [285, 418],
      [387, 437],
      [511, 489],
      [741, 537],
    ],
    "#5e385c",
    19,
    (x) => 1 - x / 741,
  );
  shore(
    [
      [555, 538],
      [764, 494],
      [921, 484],
      [1031, 424],
      [1143, 399],
      [1246, 347],
      [1440, 337],
    ],
    "#562c54",
    24,
    (x) => (x - 555) / 885,
  );
  fill(
    gradient(400, 541, [
      [0, "#f08a7400"],
      [1, "#ffa28596"],
    ]),
    0,
    400,
    W,
    142,
  );
  shore(
    [
      [0, 377],
      [125, 396],
      [287, 459],
      [426, 509],
      [574, 535],
    ],
    "#392d51",
    47,
    (x) => 1 - x / 574,
  );
  shore(
    [
      [739, 538],
      [920, 517],
      [1079, 496],
      [1175, 460],
      [1258, 453],
      [1440, 377],
    ],
    "#312847",
    63,
    (x) => (x - 739) / 701,
  );
  shore(
    [
      [0, 469],
      [80, 469],
      [225, 516],
      [348, 537],
    ],
    "#191e36",
    119,
    (x) => 1 - x / 348,
  );
  shore(
    [
      [1138, 536],
      [1321, 506],
      [1440, 492],
    ],
    "#191e36",
    125,
    (x) => (x - 1138) / 302,
  );
  // Broken lines reflect the scene with increasing wave amplitude.
  const reflection = makeCanvas();
  reflection.width = W;
  reflection.height = horizon;
  reflection.getContext("2d").drawImage(canvas, 0, 0);
  for (let y = horizon; y < H; y++) {
    const t = (y - horizon) / (H - horizon);
    const src = Math.max(
      0,
      Math.min(
        horizon - 1,
        Math.floor(horizon - 1 - t * 337 + (rand() - 0.5) * 29 * t),
      ),
    );
    const offset = Math.floor((rand() - 0.5) * (t * 58 + 4));
    ctx.drawImage(reflection, 0, src, W, 1, -32 + offset, y, W + 64, 1);
  }
  fill(
    gradient(horizon, H, [
      [0, "#fc91795e"],
      [0.3, "#7a395a52"],
      [1, "#151b3aca"],
    ]),
    0,
    horizon,
    W,
    H - horizon,
  );
  for (let i = 0; i < 2100; i++) {
    const t = rand(),
      x = rand() * W,
      y = horizon + t * (H - horizon);
    const near = Math.abs(x - sunX) < 57 + t * rand() * 135;
    const w = (1 + t * 39) * rand() + 3;
    ctx.globalAlpha = rand() * 0.58;
    fill(
      near ? "#ffce88" : rand() > 0.57 ? "#eb897c" : "#3d2f53",
      x - w / 2,
      y,
      w,
      0.48 + 1.26 * t,
    );
  }
  ctx.globalAlpha = 1;
  // Small silhouettes give scale without obscuring the gradient.
  [
    [382, 200, 14],
    [337, 181, 10],
    [303, 208, 7],
    [408, 161, 6],
    [277, 168, 5],
  ].forEach(([x, y, s]) => {
    ctx.beginPath();
    ctx.moveTo(x - s, y - s * 0.52);
    ctx.quadraticCurveTo(x - s * 0.35, y - s * 0.56, x, y);
    ctx.quadraticCurveTo(x + s * 0.22, y - s * 0.65, x + s, y - s * 0.77);
    ctx.quadraticCurveTo(x + s * 0.53, y - s * 0.43, x, y + s * 0.18);
    ctx.closePath();
    ctx.fillStyle = "#372741";
    ctx.fill();
  });
  const ink = "#0f172a";
  const bank = ridge(
    [
      [0, 697],
      [95, 724],
      [179, 739],
      [296, 827],
      [410, 849],
      [502, 891],
      [723, 910],
      [837, 875],
      [975, 804],
      [1085, 795],
      [1209, 752],
      [1297, 709],
      [1440, 667],
    ],
    0.128,
  );
  polygon([...bank, [1440, H], [0, H]], ink);
  bank.forEach(([x, y], i) => {
    if (y >= 890 || i % 2) return;
    const s = Math.max(0, 1 - Math.min(x, 1440 - x) / 520);
    const size = (0.15 + rand() ** 3) * 68 * s;
    fir(x, y + 2, size, ink);
  });
  [
    [17, 720, 348],
    [91, 745, 251],
    [151, 761, 211],
    [225, 795, 134],
    [281, 832, 177],
    [348, 863, 76],
    [390, 873, 100],
    [1020, 820, 87],
    [1105, 810, 135],
    [1178, 784, 183],
    [1254, 761, 260],
    [1296, 741, 195],
    [1329, 724, 384],
    [1398, 708, 347],
    [1431, 706, 450],
  ].forEach(([x, y, h]) => fir(x, y, h, ink));
  // Reproducible fine texture makes the source visibly distinct from clusters.
  const image = ctx.getImageData(0, 0, W, H);
  for (let p = 0; p < image.data.length; p += 4) {
    const grain = (rand() + rand() - 1) * 3;
    for (let j = 0; j < 3; j++) image.data[p + j] += grain;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
if (typeof module !== "undefined") module.exports = makeSample;
