# Prism Score

Each of 48 slices picks out bright edges in 18 pitch bands. Color shifts the harmonic mix. The editable layer overrides the automatic notes. This is a deterministic instrument, not a trained music generator.

## Lab companion

Open [Color studio](web/lab.html) for the separate Lenshift workspace. The following notes refer to that companion.

## Lenshift

Lenshift is an in-browser image quantization studio. A photograph can contain millions of distinct RGB triples. This tool fits a small palette to the image, assigns every pixel to a swatch and lets the viewer inspect what each color represents. It also measures the cost of the approximation.

### Try the studio

- Start with **Alpine dusk**, an original deterministic landscape generated in `web/sample.js`. Fine trees, reflected mountain silhouettes and broad sky gradients reveal different kinds of quantization artifacts.
- Drag the split handle or use the arrow keys while the comparison control has focus. Switch between Original, Split and Result. The expand button opens a larger preview. Escape returns to the normal workspace.
- Select **Open image** or drop a local still JPEG, PNG or WebP. The studio accepts up to 25 MiB and 56 megapixels. It fits the working copy within 1,920 pixels per side and two million pixels total, composites transparency onto white and displays the working dimensions.
- Set a target of 2 to 16 colors, choose CIELAB or RGB, and try a maximum of 1 to 40 iterations. A seed between 0 and 99,999 controls sampling and initialization. Reset restores the default settings and split without replacing the current image. Load sample restores the built-in illustration.
- Click a dominant swatch to isolate all pixels assigned to it. The other regions dim or lighten to provide contrast. Click again or choose Exit isolation to return. Copy HEX copies the selected color or the whole palette.
- Export the entire quantized working image as PNG, the palette as SVG or CSS, or settings and measurements as JSON. A PNG export ignores the split position and isolation overlay.

Images stay in browser memory. There are no remote runtime dependencies, persisted uploads or server-side inference calls.

### Design and implementation

The canvas preview separates the original pixels from the reduced image so moving the divider only changes a clipping region. Changing the palette settings launches a fresh calculation. Range changes are debounced and superseded workers are terminated. Each job has a monotonically increasing identifier so a delayed result cannot replace a newer one. The worker returns the output RGBA buffer, cluster IDs, palette and statistics. The same engine can run synchronously if workers are unavailable.

- `web/index.html` and `web/studio.css` define the responsive editor and dialogs.
- `web/studio.js` handles decoding, controls, cancellation, accessible comparison, isolation and exports.
- `web/engine.js` contains the color transformations and clustering algorithm. It also exports a Node-compatible API for numerical tests.
- `web/worker.js` transfers typed result buffers to the user interface.
- `web/sample.js` draws the built-in calibration image from a seeded sequence of vector shapes and a deterministic texture.
- `tests/quantize.test.cjs` checks the shared engine and worker protocol using Node's built-in test runner.

### From pixels to a palette

1. **Prepare features.** In RGB mode, use the three encoded sRGB byte values. In Lab mode, undo the sRGB transfer function, convert linear RGB to XYZ and form CIELAB coordinates with the D65 reference white. This keeps one white point across both transformations. CSS lab() colors use a different reference white, so raw coordinates here should not be copied directly into a CSS lab() declaration.
2. **Bound the fit.** Use all working pixels up to 24,576. Above this limit, divide the flattened image into equal intervals and draw one seeded sample per interval. Common colors occur repeatedly and therefore contribute more to the objective.
3. **Seed the centers.** Choose a random first sample. For each subsequent center, draw with probability proportional to the squared distance from each sample to its nearest existing center. This is k-means++ initialization. Stop adding centers if all remaining distances are effectively zero.
4. **Run Lloyd's method.** Assign each sample to its nearest center and average the vectors in each cluster. Empty clusters keep their previous centers. For sample vectors xᵢ and centers μⱼ, the objective is the sum over i of minⱼ ‖xᵢ − μⱼ‖². Stop after the configured number of updates or when all centers move less than 0.01 feature units.
5. **Create display colors.** Convert the fitted centers to sRGB, clamp channels to the representable range, round to bytes and merge identical swatches. Assign every working pixel again using these realizable colors in the selected feature space. Remove unused swatches and rank the others by pixel count. Region isolation retains the original cluster IDs even when the presentation order changes.

For N working pixels, M fit samples, K colors and T iterations, the work is O(MKT + NK). Memory is O(N + M + K). The full-resolution nearest-color pass frequently dominates the fit for large images.

### Interpreting the measurements

**K-means error** plots the square root of the mean squared nearest-center distance on the fit sample at the beginning of each iteration. It is measured in the chosen feature space, so CIELAB and RGB curves use different scales. This curve precedes gamut clipping, rounding and final reassignment.

**Mean ΔE₇₆** measures the average Euclidean distance between each working pixel and its exported color in D65 Lab, including when the clustering was performed in RGB. This common reference makes comparison across modes possible. Perception varies by color and context.

**Raw size ratio** compares 3N RGB bytes with an estimated indexed representation of ceil(Nb / 8) + 3K bytes, where b = max(1, ceil(log₂ K)) and K counts occupied swatches. This idealized packing excludes file headers, row padding and compression. The downloaded PNG uses the browser's encoder. Its actual byte size can differ substantially from the estimate.

### Reproduction and checks

From the project root, serve the static files locally.

```sh
python3 -m http.server 8080 --directory web
```

Open the local server at port 8080. No package installation, model weights or build step are required. Run the algorithm checks with a recent Node.js release.

```sh
node --test tests/*.test.cjs
```

All **13 tests passed** on Node.js 24.24.0. Checks include D65 primary and neutral reference points, 1,728 RGB round trips, solid-color and low-color inputs, seeded sampling, both feature spaces, monotone fit error, nearest exported colors, independent mean-error recomputation, bit packing, malformed settings and worker message handling.

The final regression test generates 36,001 opaque synthetic pixels with a seeded channel generator. Both runs use the same 24,576 sampled pixels, eight requested colors, seed 13 and a 16-pass limit.

| Fit space | Initial sample RMS | Last recorded sample RMS | Mean ΔE₇₆ over all pixels |
| --- | ---: | ---: | ---: |
| D65 Lab | 39.0755 | 24.8393 | 23.4914 |
| Encoded RGB | 84.0426 | 61.0004 | 27.8147 |

Both outputs used 8 colors and had an estimated 13,525 indexed bytes for 108,003 raw RGB bytes. The Lab fit gave lower mean ΔE₇₆ on this particular fixture. The fixture tests numerical reproducibility and makes no claim about the relative quality on all photographs. Browser-specific image decoding, resampling and canvas rasterization can produce small differences in interactive results.

### Limitations and interview discussion

- **What counts as a segment?** A segment here is a cluster of similar colors. Separate objects can share the same label and one object can span many labels. Adding spatial coordinates with a tunable weight could encourage local coherence.
- **Why use a sample?** The fixed budget limits fitting time while retaining a full-image assignment pass. A small accent may be absent from the sample. A follow-up experiment could preserve rare colors with weighted histogram sampling.
- **What can change with the seed?** Initial centers and sampled pixels may change. Lloyd's method can converge to a local optimum. Several starts and selection by an independent validation sample could reduce that sensitivity.
- **Why can the plotted objective disagree with the exported error?** The curve uses training samples, squared distances and unrounded centers. The exported measurement uses all working pixels, actual display colors and the mean unsquared Lab distance.
- **What should be improved for large workloads?** Full-image reassignment is linear in pixels times palette size. Caching repeated colors or applying a GPU compute pass could improve repeated work. In the current implementation decoding a very large image can consume substantial memory before resizing.

### Technical references and credits

The implementation, calibration artwork and brand mark are original. The following references describe the underlying methods.

- [W3C CSS Color Module Level 4, color conversions](https://www.w3.org/TR/css-color-4/#color-conversion-code)
- [scikit-learn documentation on k-means initialization and convergence](https://scikit-learn.org/stable/modules/generated/sklearn.cluster.k_means.html)
- [Colour documentation on CIE 1976 color difference](https://colour.readthedocs.io/en/develop/generated/colour.difference.delta_E_CIE1976.html)

Inter and DM Sans are supplied under the SIL Open Font License. The bundled Lucide icon paths follow the Lucide license, including the applicable Feather credits. The small comparison, picture and handle glyphs are original.
