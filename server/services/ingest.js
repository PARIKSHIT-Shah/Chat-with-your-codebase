const simpleGit = require("simple-git");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const CODE_EXTENSIONS = [
  ".js", ".jsx", ".ts", ".tsx", ".py", ".java", ".go", ".rb",
  ".c", ".cpp", ".h", ".hpp", ".cs", ".php", ".md", ".json",
];

const IGNORE_DIRS = new Set([
  ".git", "node_modules", "dist", "build", "__pycache__", ".next", "venv",
]);

function repoSlug(repoUrl) {
  return crypto.createHash("md5").update(repoUrl).digest("hex").slice(0, 12);
}

async function cloneRepo(repoUrl) {
  const localPath = path.join(os.tmpdir(), "cwc-repos", repoSlug(repoUrl));
  if (fs.existsSync(localPath)) {
    // Repo already cloned previously - pull latest instead of re-cloning
    try {
      await simpleGit(localPath).pull();
    } catch (e) {
      // If pull fails (e.g. shallow clone issues), wipe and re-clone
      fs.rmSync(localPath, { recursive: true, force: true });
      await simpleGit().clone(repoUrl, localPath, ["--depth", "1"]);
    }
  } else {
    fs.mkdirSync(localPath, { recursive: true });
    await simpleGit().clone(repoUrl, localPath, ["--depth", "1"]);
  }
  return localPath;
}

function collectFiles(dir, extensions = CODE_EXTENSIONS) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const item of list) {
    if (IGNORE_DIRS.has(item)) continue;
    const fullPath = path.join(dir, item);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      results = results.concat(collectFiles(fullPath, extensions));
    } else if (extensions.some((ext) => item.endsWith(ext))) {
      // Skip huge files (>300kb) to keep ingestion fast
      if (stat.size < 300 * 1024) results.push(fullPath);
    }
  }
  return results;
}

function chunkFile(filePath, rootPath, chunkSize = 1200, overlap = 150) {
  const text = fs.readFileSync(filePath, "utf-8");
  const relativePath = path.relative(rootPath, filePath);
  const lines = text.split("\n");

  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    const slice = text.slice(start, end);
    if (slice.trim().length > 20) {
      const startLine = text.slice(0, start).split("\n").length;
      const endLine = text.slice(0, end).split("\n").length;
      chunks.push({
        file: relativePath,
        content: slice,
        startLine,
        endLine,
      });
    }
    if (end === text.length) break;
    start += chunkSize - overlap;
  }
  return chunks;
}

module.exports = { cloneRepo, collectFiles, chunkFile, repoSlug };
