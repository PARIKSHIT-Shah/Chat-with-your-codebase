let embedderPromise = null;
async function getEmbedder() {
  if (!embedderPromise) {
    const { pipeline, env } = await import("@xenova/transformers");
    env.cacheDir = "./.cache";
    embedderPromise = pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
      dtype: "q8",
    });
  }
  return embedderPromise;
}
async function embedText(text) {
  const model = await getEmbedder();
  const output = await model(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}
function yieldToEventLoop() {
  return new Promise((resolve) => setImmediate(resolve));
}
async function embedBatch(texts, onProgress, BATCH_SIZE = 8) {
  const model = await getEmbedder();
  const results = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const slice = texts.slice(i, i + BATCH_SIZE);
    const output = await model(slice, { pooling: "mean", normalize: true });
    const vectors = output.tolist();
    results.push(...vectors);
    if (onProgress) onProgress(results.length, texts.length);
    await yieldToEventLoop();
  }
  return results;
}
module.exports = { embedText, embedBatch };