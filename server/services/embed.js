// Runs a small embedding model locally in Node - no external API, no Python.
// First call downloads the model (~90mb) and caches it under server/.cache
let embedderPromise = null;

async function getEmbedder() {
  if (!embedderPromise) {
    const { pipeline, env } = await import("@xenova/transformers");
    env.cacheDir = "./.cache";
    embedderPromise = pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
  }
  return embedderPromise;
}

async function embedText(text) {
  const model = await getEmbedder();
  const output = await model(text, { pooling: "mean", normalize: true });
  return Array.from(output.data); // 384-dimension vector
}

async function embedBatch(texts, onProgress) {
  const model = await getEmbedder();
  const results = [];
  for (let i = 0; i < texts.length; i++) {
    const output = await model(texts[i], { pooling: "mean", normalize: true });
    results.push(Array.from(output.data));
    if (onProgress) onProgress(i + 1, texts.length);
  }
  return results;
}

module.exports = { embedText, embedBatch };
