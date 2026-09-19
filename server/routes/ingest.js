const express = require("express");
const router = express.Router();
const CodeChunk = require("../models/CodeChunk");
const { cloneRepo, collectFiles, chunkFile, repoSlug } = require("../services/ingest");
const { embedBatch } = require("../services/embed");

// In-memory job tracker, keyed by repo slug. Fine for a single local instance.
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

      if (files.length === 0) {
        throw new Error("No supported code files found in this repo.");
      }

      let allChunks = [];
      for (const file of files) {
        allChunks = allChunks.concat(chunkFile(file, localPath));
      }

      jobs[repo].total = allChunks.length;
      await CodeChunk.deleteMany({ repo }); // also clears old chunks on re-index

      const DB_BATCH = 20;
      for (let i = 0; i < allChunks.length; i += DB_BATCH) {
        const batch = allChunks.slice(i, i + DB_BATCH);
        const vectors = await embedBatch(batch.map((c) => c.content), null, 8);
        const docs = batch.map((chunk, idx) => ({
          ...chunk,
          repo,
          embedding: vectors[idx],
        }));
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
router.post("/ingest", async (req, res) => {
  const { repoUrl } = req.body;
  console.log("[ingest] request received:", repoUrl); // ADD
  // ...existing code...

  (async () => {
    try {
      const localPath = await cloneRepo(repoUrl);
      console.log("[ingest] cloned to", localPath); // ADD
      const files = collectFiles(localPath);
      console.log("[ingest] files found:", files.length); // ADD
      // ...
      jobs[repo].total = allChunks.length;
      console.log("[ingest] chunks:", allChunks.length); // ADD
      // ...inside the for loop, after jobs[repo].processed += batch.length;
      console.log(`[ingest] embedded ${jobs[repo].processed}/${allChunks.length}`); // ADD
    } catch (err) {
      console.error("[ingest] failed:", err); // ADD
      jobs[repo].status = "error";
      jobs[repo].error = err.message;
    }
  })();
});