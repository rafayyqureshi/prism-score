# Prism Score
 
**Play a photograph.** Turn a picture into a melody. Paint bright strokes over the scene to rewrite the notes, then save your own WAV.

[Live demo](https://prism-score-rafay.netlify.app/) · [Technical notes](GUIDE.md) · [Release notes](RELEASE.md)

![Prism Score workspace](preview.webp)

## Try it

Paint a rising diagonal across the mountains and press Play.

## Approach

Each of 48 slices picks out bright edges in 18 pitch bands. Color shifts the harmonic mix. The editable layer overrides the automatic notes. This is a deterministic instrument, not a trained music generator.

The companion **Color studio** view lets you explore a second workflow. Turn a photo into a compact color palette with perceptual clustering, then inspect the error pixel by pixel.

## Run locally

Serve the static directory with Python 3 and open [localhost](http://127.0.0.1:8000/).

    python -m http.server 8000 --bind 127.0.0.1 --directory web

Run the 15 checks with Node.js 22 or newer.

    npm test

## Layout

- `web/core.js` implements the new experiment, with interaction and rendering in `web/tool.js`.
- `web/lab.html` contains the companion workspace.
- `tests/` includes automated numerical and behavior checks.
- `GUIDE.md` documents the method, limitations and data.

Inputs are processed locally. No hosted API, secret or package installation is required for the demo. See the bundled notices for font, icon and data credits.

Part of Rafay Qureshi’s studio. Built with AI assistance.
