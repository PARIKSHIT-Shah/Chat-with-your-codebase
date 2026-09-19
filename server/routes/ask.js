const express = require("express");
const router = express.Router();
const Groq = require("groq-sdk");
const { embedText } = require("../services/embed");
const { searchSimilarChunks } = require("../services/vectorSearch");
const { repoSlug } = require("../services/ingest");
const CodeChunk = require("../models/CodeChunk");

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

router.post("/ask", async (req, res) => {
  try {
    const { repoUrl, question } = req.body;
    if (!repoUrl || !question) {
      return res.status(400).json({ error: "repoUrl and question are required" });
    }

    const repo = repoSlug(repoUrl);

    const indexedCount = await CodeChunk.countDocuments({ repo });
    if (indexedCount === 0) {
      return res.status(400).json({ error: "This repo hasn't been ingested yet. Click 'Ingest repo' first." });
    }

    const queryEmbedding = await embedText(question);
    const retrieved = await searchSimilarChunks(repo, queryEmbedding, 4);

    const context = retrieved
      .map((r) => `File: ${r.file} (lines ${r.startLine}-${r.endLine})\n\`\`\`\n${r.content}\n\`\`\``)
      .join("\n\n");

    const prompt = `You are a senior engineer explaining a codebase to a teammate. Answer the question using ONLY the code context below. Be specific, mention file names and line numbers you used, and say clearly if the context doesn't contain the answer.

Context:
${context}

Question: ${question}

Answer:`;

    const completion = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
    });

    res.json({
      answer: completion.choices[0].message.content,
      snippets: retrieved.map((r) => ({
        file: r.file,
        content: r.content,
        startLine: r.startLine,
        endLine: r.endLine,
        score: r.score,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
