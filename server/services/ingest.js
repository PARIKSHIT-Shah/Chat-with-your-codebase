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
  "coverage",
]);

// Files that create many chunks but add no value
const SKIP_FILE = /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|\.min\.js|\.map)$/;

const MAX_FILES = 150;
const MAX_FILE_SIZE = 100 * 1024; // skip files over 100 KB

function repoSlug(repoUrl) {
  return crypto.createHash("md5").update(repoUrl).digest("hex").slice(0, 12);
}

// change the default cache directory for @xenova/transformers to avoid permission issues in some environments


process.env.GIT_TERMINAL_PROMPT = "0";

function git(baseDir) {
  return baseDir ? simpleGit(baseDir) : simpleGit();

}

async function cloneRepo(repoUrl) {
  const localPath = path.join(os.tmpdir(), "cwc-repos", repoSlug(repoUrl));
  if (fs.existsSync(localPath)) {
    try {
      await git(localPath).pull();
    } catch (e) {
      // If pull fails (e.g. shallow clone issues), wipe and re-clone
      fs.rmSync(localPath, { recursive: true, force: true });
      await git().clone(repoUrl, localPath, ["--depth", "1"]);
    }
  } else {
    fs.mkdirSync(localPath, { recursive: true });
    await git().clone(repoUrl, localPath, ["--depth", "1"]);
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
    } else if (
      extensions.some((ext) => item.endsWith(ext)) &&
      !SKIP_FILE.test(item)
    ) {
      if (stat.size < MAX_FILE_SIZE) results.push(fullPath);
    }
  }
  return results.slice(0, MAX_FILES);
}

function chunkFile(filePath, rootPath, chunkSize = 1000, overlap = 100) {
  const text = fs.readFileSync(filePath, "utf-8");
  const relativePath = path.relative(rootPath, filePath);

  // Where each line starts, computed once (the old version re-split
  // the whole file for every chunk, which blocked the server)
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) lineStarts.push(i + 1);
  }
  const lineAt = (pos) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };

  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    const slice = text.slice(start, end);
    if (slice.trim().length > 20) {
      chunks.push({
        file: relativePath,
        content: slice,
        startLine: lineAt(start),
        endLine: lineAt(end),
      });
    }
    if (end === text.length) break;
    start += chunkSize - overlap;
  }
  return chunks;
}

module.exports = { cloneRepo, collectFiles, chunkFile, repoSlug };