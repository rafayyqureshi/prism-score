"use strict";
const $ = (id) => document.getElementById(id);
const custom = {
  picture:
    '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.8"/><path d="m4 18 4-4 3 3 5-6 5 5"/>',
  compare:
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 2v20M16 8v8"/>',
  drag: '<path d="m8 8-4 4 4 4m8-8 4 4-4 4"/>',
};
function icon(name) {
  const size = name === "drag" ? 24 : name === "compare" ? 16 : 19;
  return (
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (custom[name] || shapes[name] || "") +
    "</svg>"
  );
}
document
  .querySelectorAll("[data-icon]")
  .forEach((node) => (node.innerHTML = icon(node.dataset.icon)));

const source = $("source"),
  render = $("render");
const sourceCtx = source.getContext("2d", { willReadFrequently: true });
const renderCtx = render.getContext("2d");
const defaults = { k: 8, space: "lab", limit: 16, seed: 42 };
let config = { ...defaults };
let colors = null,
  pixels,
  filename,
  selected = null,
  mode = "split",
  previousMode = "split";
let computing = false,
  loading = false,
  serial = 0,
  importSerial = 0;
let worker,
  delay,
  indicator,
  dismiss,
  enterCount = 0;
const makeCanvas = () => document.createElement("canvas");

function notify(message) {
  $("notice").textContent = message;
  $("notice").hidden = false;
  clearTimeout(dismiss);
  dismiss = setTimeout(() => ($("notice").hidden = true), 4200);
}
function toggleActions() {
  const disabled = !colors || computing || loading;
  $("export").disabled = disabled;
  $("copy").disabled = disabled;
  for (const swatch of $("palette").children) swatch.disabled = disabled;
}
function placeImage() {
  const stage = $("stage");
  const scale = Math.min(
    stage.clientWidth / source.width,
    stage.clientHeight / source.height,
  );
  if (!Number.isFinite(scale) || scale <= 0) return;
  $("picture").style.width = source.width * scale + "px";
  $("picture").style.height = source.height * scale + "px";
  split();
}
function split() {
  const fraction = Number($("split").value);
  $("picture").style.setProperty("--split", fraction + "%");
  const originalWidth = ($("picture").clientWidth * fraction) / 100;
  document.querySelector(".label.original").style.visibility =
    originalWidth < 104 ? "hidden" : "visible";
  $("resultLabel").style.visibility =
    $("picture").clientWidth - originalWidth < 105 ? "hidden" : "visible";
}
$("split").addEventListener("input", split);
new ResizeObserver(placeImage).observe($("stage"));
function setMode(next) {
  mode = next;
  $("picture").dataset.mode = mode;
  document.querySelectorAll("[data-mode][aria-pressed]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.mode === mode);
  });
}
document.querySelectorAll("#views button").forEach(
  (btn) =>
    (btn.onclick = () => {
      clearMask(false);
      setMode(btn.dataset.mode);
    }),
);
function expand() {
  const on = document.body.classList.toggle("focus");
  const label = on ? "Exit expanded preview" : "Expand preview";
  $("expand").innerHTML = icon(on ? "minimize" : "maximize");
  $("expand").setAttribute("aria-label", label);
  $("expand").title = label;
  for (const el of document.querySelectorAll(
    "header,#paletteSection,aside,footer",
  ))
    el.inert = on;
  requestAnimationFrame(placeImage);
}
$("expand").onclick = expand;
window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
  if (document.body.classList.contains("focus")) expand();
  else if (selected) clearMask();
});
function paintResult() {
  if (colors)
    renderCtx.putImageData(
      new ImageData(colors.result, source.width, source.height),
      0,
      0,
    );
}
function clearMask(restoreMode = true) {
  if (!selected) return;
  selected = null;
  $("clearMask").hidden = true;
  $("selectHint").textContent = "Select a swatch to isolate";
  $("copy").querySelector("span").textContent = "Copy HEX";
  for (const item of $("palette").children)
    item.setAttribute("aria-pressed", "false");
  paintResult();
  if (restoreMode) setMode(previousMode);
}
$("clearMask").onclick = () => clearMask();
function isolate(item, button) {
  if (!colors || computing) return;
  if (selected?.id === item.id) {
    clearMask();
    return;
  }
  if (!selected) previousMode = mode;
  selected = item;
  for (const swatch of $("palette").children)
    swatch.setAttribute("aria-pressed", swatch === button);
  const img = new ImageData(source.width, source.height);
  const dark =
    item.color[0] * 0.21 + item.color[1] * 0.72 + item.color[2] * 0.07 < 85;
  for (let p = 0; p < colors.indices.length; p++) {
    const on = colors.indices[p] === item.id;
    const q = 4 * p;
    for (let i = 0; i < 3; i++) {
      const value = colors.result[q + i];
      img.data[q + i] = on ? value : (dark ? 179 : 18) + value * 0.095;
    }
    img.data[q + 3] = 255;
  }
  setMode("result");
  renderCtx.putImageData(img, 0, 0);
  $("clearMask").hidden = false;
  $("selectHint").textContent = item.count.toLocaleString("en-US") + " pixels";
  $("copy").querySelector("span").textContent = "Copy " + item.hex;
}
function drawPalette() {
  const list = $("palette");
  list.replaceChildren();
  const n = colors.palette.length;
  list.style.setProperty("--columns", n > 8 ? Math.ceil(n / 2) : n);
  list.style.setProperty("--mobile-cols", Math.ceil(n / Math.ceil(n / 4)));
  for (const item of colors.palette) {
    const button = document.createElement("button");
    const percent = (100 * item.count) / colors.indices.length;
    const share = percent < 0.05 ? "<0.1%" : percent.toFixed(1) + "%";
    button.className = "swatch";
    button.setAttribute("aria-pressed", "false");
    button.setAttribute(
      "aria-label",
      "Isolate " + item.hex + ", " + share + " of image",
    );
    button.title =
      "Isolate " +
      item.hex +
      " · " +
      item.count.toLocaleString("en-US") +
      " pixels";
    const sample = document.createElement("i");
    sample.style.backgroundColor = item.hex;
    const hex = document.createElement("b");
    hex.textContent = item.hex;
    const area = document.createElement("small");
    area.textContent = share;
    button.append(sample, hex, area);
    button.onclick = () => isolate(item, button);
    list.append(button);
  }
}
function report() {
  const { history, delta, storage, palette, samples, converged } = colors;
  $("resultLabel").textContent =
    palette.length + " color" + (palette.length === 1 ? "" : "s");
  $("delta").textContent = delta.toFixed(2);
  $("ratio").textContent = storage.factor.toFixed(1) + "×";
  $("ratio").title =
    storage.raw.toLocaleString("en-US") +
    " RGB bytes / " +
    storage.indexed.toLocaleString("en-US") +
    " estimated indexed bytes";
  $("passes").textContent = history.length + " / " + config.limit + " passes";
  $("samples").textContent = samples.toLocaleString("en-US") + " samples";
  $("converged").textContent = converged ? "Converged" : "Limit reached";
  $("rms").textContent =
    "RMS " +
    history[0].toFixed(2) +
    (history.length === 1 ? "" : " to " + history.at(-1).toFixed(2));
  const min = Math.min(...history),
    max = Math.max(...history);
  const points = history.map((error, i) => {
    const x = history.length === 1 ? 150 : 3 + (294 * i) / (history.length - 1);
    const y = max === min ? 35 : 6 + (51 * (max - error)) / (max - min);
    return [x, y];
  });
  const path = "M" + points.map((p) => p.join(" ")).join(" L");
  const title =
    "Sample RMS in " +
    (config.space === "lab" ? "Lab" : "RGB") +
    " units by pass — " +
    history.map((v) => v.toFixed(2)).join(", ");
  $("curve").innerHTML =
    "<title>" +
    title +
    '</title><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff896a" stop-opacity=".35"/><stop offset="100%" stop-color="#ff896a" stop-opacity=".01"/></linearGradient></defs>' +
    '<path d="M0 6H300 M0 31H300 M0 57H300" stroke="#ffffff24" stroke-dasharray="3 5"/>' +
    (history.length === 1
      ? ""
      : '<path d="' +
        path +
        ' L297 70 H3 Z" fill="url(#fade)"/><path d="' +
        path +
        '" stroke="#ff886a" stroke-width="2" fill="none" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>') +
    points
      .map(
        ([x, y], i) =>
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="' +
          (i === points.length - 1 ? 3 : history.length < 22 ? 2 : 1) +
          '" fill="#ffa088"><title>Pass ' +
          (i + 1) +
          " · " +
          history[i].toFixed(3) +
          "</title></circle>",
      )
      .join("");
  $("curve").setAttribute("aria-label", title);
}
function compute(wait = 110) {
  clearMask();
  const token = ++serial;
  clearTimeout(delay);
  clearTimeout(indicator);
  worker?.terminate();
  worker = null;
  computing = true;
  toggleActions();
  $("workspace").setAttribute("aria-busy", "true");
  indicator = setTimeout(() => ($("pending").hidden = false), 170);
  function finish(out) {
    if (token !== serial) return;
    clearTimeout(indicator);
    $("pending").hidden = true;
    $("workspace").setAttribute("aria-busy", "false");
    worker?.terminate();
    worker = null;
    computing = false;
    if (out.error) {
      colors = null;
      $("palette").replaceChildren();
      $("curve").replaceChildren();
      for (const id of [
        "delta",
        "ratio",
        "passes",
        "samples",
        "converged",
        "rms",
      ])
        $(id).textContent = "—";
      $("resultLabel").textContent = "Unavailable";
      renderCtx.drawImage(source, 0, 0);
      notify("Could not finish clustering. Reset or try a smaller image.");
    } else {
      colors = out;
      paintResult();
      drawPalette();
      report();
    }
    toggleActions();
  }
  const settings = { ...config };
  function fallback() {
    if (token !== serial) return;
    try {
      finish(LenshiftEngine.quantize(pixels, settings));
    } catch {
      finish({ error: true });
    }
  }
  delay = setTimeout(() => {
    try {
      worker = new Worker("./worker.js");
      worker.onmessage = (e) => finish(e.data);
      worker.onerror = (event) => {
        event.preventDefault();
        fallback();
      };
      worker.postMessage({ pixels, config: settings });
    } catch {
      fallback();
    }
  }, wait);
}
function acceptImage(canvas, label, isSample) {
  const { width, height } = canvas;
  const data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
  clearMask();
  colors = null;
  pixels = data;
  source.width = render.width = width;
  source.height = render.height = height;
  sourceCtx.drawImage(canvas, 0, 0);
  renderCtx.drawImage(canvas, 0, 0);
  filename = label;
  $("name").textContent = label;
  $("name").title = label;
  $("dimensions").textContent = width + " × " + height + " px";
  $("resultLabel").textContent = "Result";
  $("sample").hidden = isSample;
  $("split").value = 48;
  setMode("split");
  placeImage();
  compute(0);
}
function sample() {
  importSerial++;
  loading = false;
  acceptImage(makeSample(makeCanvas(), makeCanvas), "Alpine dusk", true);
}
$("sample").onclick = sample;
async function loadPhoto(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    notify("Choose a JPEG, PNG or WebP image.");
    return;
  }
  if (file.size > 25 * 1024 * 1024) {
    notify("Choose an image smaller than 25 MiB.");
    return;
  }
  const token = ++importSerial;
  loading = true;
  toggleActions();
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (token !== importSerial) return;
    const w = img.naturalWidth,
      h = img.naturalHeight;
    if (!w || !h || w * h > 56000000)
      throw Error("Image dimensions unsupported");
    const scale = Math.min(
      1,
      1920 / Math.max(w, h),
      Math.sqrt(2000000 / (w * h)),
    );
    const c = makeCanvas();
    c.width = Math.max(1, Math.floor(w * scale));
    c.height = Math.max(1, Math.floor(h * scale));
    const ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, c.width, c.height);
    acceptImage(c, file.name, false);
    if (scale < 1)
      notify("Working copy resized to " + c.width + " × " + c.height + " px.");
  } catch {
    if (token === importSerial)
      notify(
        "Could not open this image. Try a valid file up to 56 megapixels.",
      );
  } finally {
    URL.revokeObjectURL(url);
    if (token === importSerial) {
      loading = false;
      toggleActions();
    }
  }
}
$("open").onclick = () => $("file").click();
$("file").onchange = () => {
  loadPhoto($("file").files[0]);
  $("file").value = "";
};
for (const eventName of ["dragenter", "dragleave", "dragover", "drop"]) {
  window.addEventListener(eventName, (event) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    if (document.querySelector("dialog[open]")) return;
    if (eventName === "dragenter") enterCount++;
    if (eventName === "dragleave") enterCount = Math.max(0, enterCount - 1);
    if (eventName === "drop") {
      enterCount = 0;
      loadPhoto(event.dataTransfer.files[0]);
    }
    $("drop").hidden = !enterCount;
  });
}
function values() {
  for (const id of ["k", "limit"]) {
    const input = $(id);
    input.value = config[id];
    $(id + "Value").textContent = config[id] + (id === "k" ? " colors" : "");
    input.style.setProperty(
      "--progress",
      ((input.valueAsNumber - input.min) / (input.max - input.min)) * 100 + "%",
    );
  }
  $("seed").value = config.seed;
  document
    .querySelectorAll("#spaces button")
    .forEach((btn) =>
      btn.setAttribute("aria-pressed", btn.dataset.space === config.space),
    );
}
for (const id of ["k", "limit"]) {
  $(id).oninput = () => {
    config[id] = $(id).valueAsNumber;
    values();
    compute();
  };
}
document.querySelectorAll("#spaces button").forEach(
  (btn) =>
    (btn.onclick = () => {
      if (config.space === btn.dataset.space) return;
      config.space = btn.dataset.space;
      values();
      compute(0);
    }),
);
$("seed").onchange = () => {
  const seed = $("seed").valueAsNumber;
  if (!Number.isInteger(seed) || seed < 0 || seed > 99999) {
    notify("Use a whole-number seed from 0 to 99,999.");
    values();
    return;
  }
  config.seed = seed;
  values();
  compute(0);
};
$("seed").onkeydown = (event) => {
  if (event.key === "Enter") $("seed").blur();
};
$("shuffle").onclick = () => {
  config.seed = (config.seed + 1 + Math.floor(Math.random() * 99999)) % 100000;
  values();
  compute(0);
};
$("reset").onclick = () => {
  config = { ...defaults };
  values();
  clearMask();
  $("split").value = 48;
  split();
  setMode("split");
  compute(0);
};
$("copy").onclick = async () => {
  const text = selected
    ? selected.hex
    : colors.palette.map((p) => p.hex).join(", ");
  try {
    await navigator.clipboard.writeText(text);
    notify(selected ? "Copied " + text : "Palette copied");
  } catch {
    $("codes").value = text;
    $("copyHelp").showModal();
    $("codes").focus();
    $("codes").select();
  }
};
$("about").onclick = $("explain").onclick = () => $("help").showModal();
document
  .querySelectorAll(".close")
  .forEach((btn) => (btn.onclick = () => btn.closest("dialog").close()));
$("export").onclick = () => {
  $("summary").textContent =
    source.width +
    " × " +
    source.height +
    " px · " +
    colors.palette.length +
    " colors · " +
    (config.space === "lab" ? "CIELAB" : "RGB");
  $("downloads").showModal();
};
function save(blob, name) {
  if (!blob) {
    notify("Image export failed. Try a smaller file.");
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function paletteSVG() {
  const items = colors.palette;
  const columns = Math.min(4, items.length);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    columns * 222 +
    '" height="' +
    Math.ceil(items.length / columns) * 202 +
    '">' +
    '<rect width="100%" height="100%" fill="#fff"/>' +
    items
      .map(({ hex, count }, i) => {
        const x = (i % columns) * 222 + 10,
          y = Math.floor(i / columns) * 202 + 10;
        return (
          '<g transform="translate(' +
          x +
          " " +
          y +
          ')"><rect width="202" height="147" rx="9" fill="' +
          hex +
          '"/>' +
          '<text x="0" y="174" font-size="18" font-family="sans-serif">' +
          hex +
          "</text>" +
          '<text x="202" y="174" text-anchor="end" font-size="16" font-family="sans-serif">' +
          ((100 * count) / colors.indices.length).toFixed(2) +
          "%</text></g>"
        );
      })
      .join("") +
    "</svg>"
  );
}
function download(type) {
  if (!colors || loading || computing) return;
  const base =
    (filename
      .replace(/\.[^.]+$/, "")
      .replace(/[^\w-]+/g, "-")
      .slice(0, 80) || "lenshift") +
    "-" +
    colors.palette.length;
  const name = base + "-colors." + type;
  if (type === "png") {
    const image = makeCanvas();
    image.width = source.width;
    image.height = source.height;
    image
      .getContext("2d")
      .putImageData(
        new ImageData(colors.result, image.width, image.height),
        0,
        0,
      );
    image.toBlob((blob) => save(blob, name), "image/png");
  } else if (type === "json") {
    const data = {
      width: source.width,
      height: source.height,
      settings: config,
      colors: colors.palette.map(({ color, hex, count }) => ({
        rgb: color,
        hex,
        pixels: count,
        share: count / colors.indices.length,
      })),
      meanDeltaE76: colors.delta,
      storageEstimate: colors.storage,
      samples: colors.samples,
      sampleRMSE: colors.history,
      converged: colors.converged,
    };
    save(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      name,
    );
  } else if (type === "css") {
    const css =
      ":root {\n" +
      colors.palette
        .map(({ hex }, i) => "  --lenshift-" + (i + 1) + ": " + hex + ";")
        .join("\n") +
      "\n}\n";
    save(new Blob([css], { type: "text/css" }), name);
  } else if (type === "svg") {
    save(new Blob([paletteSVG()], { type: "image/svg+xml" }), name);
  }
  $("downloads").close();
}
document
  .querySelectorAll("[data-type]")
  .forEach((btn) => (btn.onclick = () => download(btn.dataset.type)));
values();
sample();
