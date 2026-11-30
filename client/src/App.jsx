import { useEffect, useRef, useState } from "react";
import axios from "axios";
import "./App.css";
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "/api" });

export default function App() {
  const [repoUrl, setRepoUrl] = useState("");
  const [activeRepo, setActiveRepo] = useState("");
  const [job, setJob] = useState(null); // { status, processed, total }
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]); // { question, answer, snippets, error }
  const [asking, setAsking] = useState(false);
  const pollRef = useRef(null);
  const threadRef = useRef(null);

  useEffect(() => {
    return () => clearTimeout(pollRef.current);
  }, []);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, asking]);

  const startIngest = async () => {
    const url = repoUrl.trim();
    if (!url) return;
    setActiveRepo(url);
    setJob({ status: "running", processed: 0, total: 0 });

    try {
      await api.post("/ingest", { repoUrl: url }, { timeout: 650000 });
    } catch (err) {
      setJob({ status: "error", error: err.response?.data?.error || err.message });
      return;
    }

    clearTimeout(pollRef.current);
    let failures = 0;

    // Wait for each response before asking again
    const poll = async () => {
      try {
        const { data } = await api.get(
          `/ingest/status/${encodeURIComponent(url)}`,
          { timeout: 10000 }
        );
        failures = 0;
        if (data.status === "not_started") {
          setJob({ status: "error", error: "Server lost the job. Click Index again." });
          return;
        }
        setJob(data);
        if (data.status === "done" || data.status === "error") return;
      } catch {
        failures += 1;
        if (failures >= 5) {
          setJob({ status: "error", error: "Cannot reach the server. Is the backend running?" });
          return;
        }
      }
      pollRef.current = setTimeout(poll, 1500);
    };
    poll();
  };

  const askQuestion = async () => {
    const q = question.trim();
    if (!q || !activeRepo || asking) return;

    setMessages((prev) => [...prev, { question: q }]);
    setQuestion("");
    setAsking(true);

    try {
      const { data } = await api.post("/ask", { repoUrl: activeRepo, question: q });
      setMessages((prev) =>
        prev.map((m, i) =>
          i === prev.length - 1 ? { ...m, answer: data.answer, snippets: data.snippets } : m
        )
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((m, i) =>
          i === prev.length - 1
            ? { ...m, error: err.response?.data?.error || err.message }
            : m
        )
      );
    } finally {
      setAsking(false);
    }
  };

  const indexed = job?.status === "done";
  const progressPct = job?.total ? Math.round((job.processed / job.total) * 100) : 0;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <span className="dot" />
            rag / codebase
          </div>
          <h1>Chat with your codebase</h1>
          <p>Point this at a public repo and ask it questions in plain language.</p>
        </div>

        <div>
          <span className="field-label">Repository URL</span>
          <input
            className="repo-input"
            placeholder="https://github.com/user/repo.git"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && startIngest()}
          />
          <button
            className="btn btn-primary"
            onClick={startIngest}
            disabled={job?.status === "running"}
          >
            {job?.status === "running" ? "Indexing..." : "Index repository"}
          </button>
        </div>

        {job && (
          <div className="status-block">
            <div className="status-row">
              <span>Status</span>
              <span className={`status-pill ${job.status}`}>{job.status}</span>
            </div>
            {job.status === "running" && (
              <>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
                <div>{job.processed}/{job.total || "?"} chunks embedded</div>
              </>
            )}
            {job.status === "done" && <div>{job.fileCount} files indexed and ready.</div>}
            {job.status === "error" && <div style={{ color: "var(--danger)" }}>{job.error}</div>}
          </div>
        )}

        <div className="sidebar-footer" style={{ whiteSpace: "pre-line" }}>
          {"Embeddings run locally via transformers.js.\n We are Using Groq AI for generating answers."}
        </div>
      </aside>

      <main className="main">
        <div className="thread" ref={threadRef}>
          {messages.length === 0 && (
            <div className="empty-state">
              <div className="glyph">{"{ }"}</div>
              <p>
                {indexed
                  ? "Repo indexed. Ask something like \u201cwhere is authentication handled?\u201d"
                  : "Index a repository on the left to start asking questions about it."}
              </p>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="msg-question">{m.question}</div>

              {m.error && <div className="error-banner">{m.error}</div>}

              {!m.error && !m.answer && asking && i === messages.length - 1 && (
                <div className="thinking">
                  searching codebase <span className="cursor" />
                </div>
              )}

              {m.answer && (
                <div className="msg-block">
                  <div className="answer-card">{m.answer}</div>
                  {m.snippets?.length > 0 && (
                    <div className="snippets">
                      {m.snippets.map((s, j) => (
                        <div className="snippet-card" key={j}>
                          <div className="snippet-header">
                            <span>
                              {s.file} · lines {s.startLine}-{s.endLine}
                            </span>
                            <span className="snippet-score">
                              {(s.score * 100).toFixed(0)}% match
                            </span>
                          </div>
                          <pre className="snippet-body">{s.content}</pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="composer">
          <input
            placeholder={indexed ? "Ask about this codebase..." : "Index a repo first"}
            value={question}
            disabled={!indexed}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && askQuestion()}
          />
          <button className="send-btn" onClick={askQuestion} disabled={!indexed || asking}>
            Ask
          </button>
        </div>
      </main>
    </div>
  );
}