panel(
  "Image score",
  "",
  btn("play", "▶︎  Play score", true) +
    file("image", "Open photo", "image/jpeg,image/webp,image/png") +
    btn("reset", "Clear brush") +
    btn("sample", "Demo"),
  "<h2>Score settings</h2>" +
    slider("speed", "Tempo", 70, 170, 112) +
    '<label>Scale<select id="scale"><option>Minor pentatonic</option><option>Major pentatonic</option><option>Whole tone</option></select></label>' +
    stat("Hand-painted notes") +
    btn("wav", "↓  Export WAV", true) +
    '<p class="note">Drag on the picture to raise or lower the melody. Bright edges supply the unpainted notes.</p>',
);
const picture = document.createElement("canvas"),
  tiny = document.createElement("canvas"),
  ink = new Map(),
  rate = 22050;
let notes = [],
  last = null;
function demo() {
  makeSample(picture, () => document.createElement("canvas"));
  analyze();
}
function analyze() {
  stop();
  ink.clear();
  tiny.width = 48;
  tiny.height = 18;
  let ctx = tiny.getContext("2d");
  ctx.drawImage(picture, 0, 0, 48, 18);
  notes = Core.trace(ctx.getImageData(0, 0, 48, 18).data);
  draw();
}
function draw(t = -1) {
  g.drawImage(picture, 0, 0, W, H);
  rect(0, 0, W, H, "#12071830");
  for (let i = 0; i < 48; i++) {
    let x = (i * W) / 48,
      y = ink.get(i) ?? notes[i].row;
    if (i % 4 === 0) rect(x, 0, 1, H, "#ffffff38");
    rect(
      x + 1,
      ((y + 0.5) * H) / 18 - 4,
      W / 48 - 3,
      8,
      ink.has(i) ? "#baff73" : "#fff8db",
    );
  }
  if (t >= 0) {
    rect(0, 0, W * t, H, "#ffe6a212");
    rect(W * t, 0, 3, H, "white");
  }
  text(
    "status",
    t >= 0 ? "Beat " + (1 + Math.floor(t * 12)) + " / 12" : "48 notes",
  );
  text("result", ink.size + " / 48");
  text("detail", fmt(720 / +el("speed").value) + " seconds · mono");
  text("play", t >= 0 ? "■  Stop" : "▶︎  Play score");
}
function song() {
  return Core.synth(
    notes,
    ink,
    +el("speed").value,
    el("scale").selectedIndex,
    rate,
  );
}
el("play").onclick = () => {
  if (source) {
    stop();
    draw();
  } else listen(song(), rate, draw, () => draw());
};
el("wav").onclick = () =>
  save("prism-score.wav", wav(song(), rate), "audio/wav");
el("reset").onclick = () => {
  stop();
  ink.clear();
  draw();
};
el("sample").onclick = demo;
pointer((x, y, start) => {
  stop();
  let i = clip(Math.floor((x * 48) / W), 0, 47),
    r = clip(Math.floor((y * 18) / H), 0, 17);
  if (!start && last && last.i !== i)
    for (let k = Math.min(i, last.i); k <= Math.max(i, last.i); k++)
      ink.set(
        k,
        Math.round(last.r + ((r - last.r) * (k - last.i)) / (i - last.i)),
      );
  ink.set(i, r);
  last = { i, r };
  draw();
}, true);
read("image", async (f) => {
  let b = await createImageBitmap(f);
  picture.width = W;
  picture.height = H;
  picture.getContext("2d").drawImage(b, 0, 0, W, H);
  b.close();
  analyze();
});
demo();
bind(
  "speed",
  () => {
    stop();
    draw();
  },
  " BPM",
);
el("scale").onchange = () => {
  stop();
  draw();
};
