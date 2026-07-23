const CodeChunk = require("../models/CodeChunk");

function cosineSimilarity(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB) + 1e-10);
}

// Plain-MongoDB-compatible similarity search: pulls candidate chunks for the
// repo and ranks them in JS. Fine up to a few thousand chunks (a typical
// small-to-medium repo). For very large codebases, swap this for MongoDB
// Atlas Vector Search ($vectorSearch aggregation stage) - see README.
async function searchSimilarChunks(repo, queryEmbedding, k = 4) {
  const candidates = await CodeChunk.find({ repo }).lean();

  const scored = candidates.map((c) => ({
    ...c,
    score: cosineSimilarity(c.embedding, queryEmbedding),
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}

module.exports = { searchSimilarChunks, cosineSimilarity };
