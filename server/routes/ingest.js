const express = require("express");
const router = express.Router();
const CodeChunk = require("../models/CodeChunk");
const { cloneRepo, collectFiles, chunkFile, repoSlug } = require("../services/ingest");
const { embedText } = require("../services/embed");

// In-memory job tracker, keyed by repo slug. Fine for a single-instance dev app.
const jobs = {};

router.post("/ingest", async (req, res) => {
  const { repoUrl } = req.body;
  if (!repoUrl) return res.status(400).json({ error: "repoUrl is required" });

  const repo = repoSlug(repoUrl);

  if (jobs[repo] && jobs[repo].status === "running") {
    return res.json({ repo, status: "already_running" });
  }

  jobs[repo] = { status: "running", processed: 0, total: 0, error: null };
  res.json({ repo, status: "started" });

  // Run ingestion in the background so the request returns immediately.
  (async () => {
    try {
      const localPath = await cloneRepo(repoUrl);
      const files = collectFiles(localPath);

      let allChunks = [];
      for (const file of files) {
        allChunks = allChunks.concat(chunkFile(file, localPath));
      }

      jobs[repo].total = allChunks.length;
      await CodeChunk.deleteMany({ repo });

      const BATCH_SIZE = 20;
      for (let i = 0; i < allChunks.length; i += BATCH_SIZE) {
        const batch = allChunks.slice(i, i + BATCH_SIZE);
        const docs = [];
        for (const chunk of batch) {
          const embedding = await embedText(chunk.content);
          docs.push({ ...chunk, repo, embedding });
        }
        await CodeChunk.insertMany(docs);
        jobs[repo].processed += batch.length;
      }

      jobs[repo].status = "done";
      jobs[repo].fileCount = files.length;
    } catch (err) {
      jobs[repo].status = "error";
      jobs[repo].error = err.message;
    }
  })();
});

router.get("/ingest/status/:repoUrl", (req, res) => {
  const repo = repoSlug(decodeURIComponent(req.params.repoUrl));
  const job = jobs[repo] || { status: "not_started" };
  res.json({ repo, ...job });
});

module.exports = router;
