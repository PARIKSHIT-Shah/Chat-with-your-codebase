# Chat with your codebase (MERN + GROQ AI)

A working RAG app: point it at a public GitHub repo, and ask plain-language
questions about the code. It retrieves the most relevant chunks and asks
Groq's Llama 3.3 70B to answer using only that code as context.

**Stack**
- **MongoDB** — stores code chunks + their embeddings
- **Express** — `/api/ingest` and `/api/ask` routes
- **React (Vite)** — chat UI
- **Node.js** — cloning, chunking, embedding (via `transformers.js`, runs locally, no Python)
- **Groq** — the LLM that writes the final answer

## 1. Prerequisites

- Node.js 18+
- A MongoDB instance — either:
  - Local: install MongoDB Community Server and run `mongod`, **or**
  - Free cloud: a [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) cluster (free tier is fine)
- A free Groq API key: https://console.groq.com/keys

## 2. Backend setup

```bash
cd server
npm install
cp .env.example .env
```

Edit `.env`:
```
GROQ_API_KEY=your_real_groq_key
MONGO_URI=mongodb://127.0.0.1:27017/chat-with-codebase
PORT=5000
```

Start it:
```bash
npm start
```

You should see:
```
MongoDB connected
Server running on http://localhost:5000
```

> First time you ingest a repo, `transformers.js` downloads a small embedding
> model (~90mb) and caches it in `server/.cache`. This only happens once.

## 3. Frontend setup

In a second terminal:
```bash
cd client
npm install
npm run dev
```

Open the URL it prints (usually `http://localhost:5173`). Vite is already
configured to proxy `/api` requests to `http://localhost:5000`.

## 4. Using the app

1. Paste a **small, public** GitHub repo URL (start small — a few dozen to a
   couple hundred files. Big monorepos will take a long time to embed on a
   laptop CPU).
2. Click **Index repository** and watch the progress bar — it clones the
   repo, splits files into overlapping chunks, embeds each chunk, and stores
   them in MongoDB.
3. Once it says **done**, ask questions like:
   - "Where is authentication handled?"
   - "What does the main entry point do?"
   - "Show me the logic that processes API requests."
4. Each answer comes with the actual snippets that were retrieved, their file
   path, line numbers, and a similarity score.

## How the retrieval works

This project ships with a **plain-MongoDB-compatible** similarity search
(`server/services/vectorSearch.js`): it pulls a repo's chunks and ranks them
by cosine similarity in JavaScript. It works with any MongoDB — local or
Atlas — no special setup required, and is plenty fast for small/medium repos.

**To scale it up**, swap that file for MongoDB Atlas's native
[Vector Search](https://www.mongodb.com/docs/atlas/atlas-vector-search/):
create a vector index on the `codechunks` collection (384 dimensions, cosine
similarity) and replace the cosine-similarity loop with a `$vectorSearch`
aggregation stage. This offloads the search to the database and scales to
much larger codebases.

## Project structure

```
chat-with-codebase/
  server/
    models/CodeChunk.js       # Mongoose schema
    services/ingest.js        # clone repo, collect files, chunk text
    services/embed.js         # local embeddings via transformers.js
    services/vectorSearch.js  # cosine-similarity retrieval
    routes/ingest.js          # POST /api/ingest, GET /api/ingest/status/:repoUrl
    routes/ask.js             # POST /api/ask
    server.js                 # Express app entry point
  client/
    src/App.jsx                # chat UI + ingestion sidebar
    src/App.css, index.css     # styling
```

## Ideas for extending this

- **Better chunking**: replace fixed-size chunking with function/class-level
  chunking using an AST parser (Tree-sitter, or `@babel/parser` for JS repos).
  This is the single biggest quality improvement you can make.
- **Metadata filtering**: filter candidate chunks by file path or keyword
  before ranking by similarity (e.g. if the question mentions "auth", only
  rank files with "auth" in the path).
- **Auto re-indexing**: add a GitHub Actions workflow or webhook that calls
  `/api/ingest` whenever new commits land on the watched repo.
- **Streaming answers**: switch the Groq call to streaming mode for a
  real-time typing effect in the UI.
- **Auth + multi-repo support**: let users manage a list of indexed repos
  and switch between them from the sidebar.

## Troubleshooting

- **"This repo hasn't been ingested yet"** — click Index repository first,
  and wait for status to say `done`.
- **Ingestion feels slow** — embeddings run on your CPU, one chunk at a time.
  A repo with ~1,000 chunks might take a few minutes on a laptop. Pick a
  smaller repo for testing.
- **MongoDB connection errors** — double check `MONGO_URI` in `server/.env`
  and that your Atlas cluster's network access allows your IP (or `0.0.0.0/0`
  for local testing).
- **Groq errors** — confirm `GROQ_API_KEY` is set and valid at
  https://console.groq.com/keys.
