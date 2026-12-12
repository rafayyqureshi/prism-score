importScripts("./engine.js");
onmessage = ({ data: { pixels, config } }) => {
  try {
    const response = LenshiftEngine.quantize(pixels, config);
    postMessage(response, [response.result.buffer, response.indices.buffer]);
  } catch (e) {
    postMessage({ error: e.message });
  }
};
