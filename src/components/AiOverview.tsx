"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

type AssistantAnswer = { summary: string; commentary: string; topic: string };
type Message = { id: number; role: "user" | "assistant"; text?: string; answer?: AssistantAnswer };

const suggestions = [
  "Which Georgia counties recorded the most fatal crashes in 2024?",
  "Compare Fulton and Gwinnett counties from 2020 through 2024.",
  "How have fatal crashes changed across Georgia over the five-year period?",
  "Which roadway classifications account for the largest number of fatal crashes?",
  "Which counties experienced the largest year-over-year changes?",
  "What are the limitations of this dataset?",
];

const welcome: Message = {
  id: 0,
  role: "assistant",
  answer: {
    topic: "Welcome",
    summary: "Ask a question about Georgia fatal-crash counts, county comparisons, yearly trends, roadway classifications, or the dataset’s limits. I’ll calculate figures from RoadLens’s processed NHTSA FARS data.",
    commentary: "Every number is prepared from the dataset; Gemini adds a short explanation. Fatal crashes are cases, while fatalities are people killed.",
  },
};

function RoadLensSidebar() {
  return (
    <aside className="sidebar">
      <a className="brand" href="/#overview" aria-label="RoadLens overview">
        <span className="brand-mark"><span /></span>
        <span><strong>RoadLens</strong><small>GEORGIA SAFETY INTELLIGENCE</small></span>
      </a>
      <div className="side-divider" />
      <span className="nav-label">WORKSPACE</span>
      <nav className="side-nav" aria-label="Main navigation">
        <a className="nav-link" href="/#overview"><span className="nav-glyph" aria-hidden="true">◫</span>Overview</a>
        <a className="nav-link" href="/#county-explorer"><span className="nav-glyph" aria-hidden="true">⌖</span>County explorer</a>
        <a className="nav-link" href="/3d-explorer"><span className="nav-glyph" aria-hidden="true">◉</span>3D Explorer</a>
        <a className="nav-link" href="/#roadway-analysis"><span className="nav-glyph" aria-hidden="true">≋</span>Roadway analysis</a>
        <a className="nav-link" href="/#methodology"><span className="nav-glyph" aria-hidden="true">ⓘ</span>Methodology & sources</a>
        <a className="nav-link active" href="/ai-overview" aria-current="page"><span className="nav-glyph" aria-hidden="true">✳</span>AI Overview</a>
      </nav>
      <div className="mobile-ai-links">
        <a className="mobile-explorer-link" href="/3d-explorer"><span aria-hidden="true">◉</span>3D Explorer</a>
        <a className="mobile-explorer-link mobile-ai-link" href="/ai-overview" aria-current="page"><span aria-hidden="true">✳</span>AI Overview</a>
      </div>
      <div className="sidebar-bottom">
        <div className="source-badge"><span className="status-dot" /><div><strong>Verified source</strong><span>NHTSA FARS · 2020–2024</span></div></div>
        <p>Fatal crash records only.<br />Counts are not risk-adjusted rates.</p>
      </div>
    </aside>
  );
}

export default function AiOverview() {
  const [messages, setMessages] = useState<Message[]>([welcome]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const nextId = useRef(1);
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  async function submitQuestion(value = question) {
    const text = value.trim();
    if (!text || pending) return;
    const userId = nextId.current++;
    setMessages((current) => [...current, { id: userId, role: "user", text }]);
    setQuestion("");
    setError("");
    setPending(true);
    try {
      const previousQuestion = [...messages].reverse().find((message) => message.role === "user")?.text;
      const response = await fetch("/api/ai-overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text, previousQuestion }),
      });
      const result = await response.json() as AssistantAnswer & { error?: string };
      if (!response.ok) throw new Error(result.error || "The analysis request failed. Please try again.");
      setMessages((current) => [...current, { id: nextId.current++, role: "assistant", answer: result }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The analysis request failed. Please try again.");
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion();
  }

  function startNewConversation() {
    setMessages([welcome]);
    setQuestion("");
    setError("");
    nextId.current = 1;
  }

  return (
    <div className="app-frame ai-frame">
      <RoadLensSidebar />
      <main className="main-content ai-main">
        <header className="topbar">
          <div className="breadcrumb"><span>GEORGIA</span><b>/</b><strong>ROADLENS INTELLIGENCE</strong></div>
          <div className="topbar-meta"><span className="live-dot" /> DATA GROUNDED IN FARS <i /> 2020–2024</div>
        </header>

        <section className="ai-hero">
          <div>
            <div className="hero-overline"><span>ANALYTICAL ASSISTANT</span><span className="hero-line" /></div>
            <h1>RoadLens <em>Intelligence</em></h1>
            <p>Ask questions about Georgia’s fatal-crash data. Verified figures come from RoadLens aggregates; Gemini helps explain the results.</p>
          </div>
          <button className="ai-new-button" type="button" onClick={startNewConversation} disabled={pending}>
            <span aria-hidden="true">＋</span>New conversation
          </button>
        </section>

        <section className="ai-workspace" aria-label="RoadLens Intelligence workspace">
          <div className="ai-chat-panel panel">
            <div className="ai-chat-heading">
              <div><span className="eyebrow">DATA CONVERSATION</span><h2>Ask RoadLens</h2></div>
              <span className="ai-grounding-badge"><i /> FARS GROUNDED</span>
            </div>

            <div className="ai-transcript" ref={transcriptRef} aria-live="polite" aria-label="Conversation">
              {messages.map((message) => message.role === "user" ? (
                <article className="ai-message ai-message-user" key={message.id}>
                  <span className="ai-message-avatar" aria-hidden="true">YOU</span>
                  <div className="ai-message-content"><span className="ai-message-label">YOUR QUESTION</span><p>{message.text}</p></div>
                </article>
              ) : (
                <article className="ai-message ai-message-assistant" key={message.id}>
                  <span className="ai-message-avatar" aria-hidden="true">R</span>
                  <div className="ai-message-content">
                    <span className="ai-message-label">ROADLENS · {message.answer?.topic.toUpperCase()}</span>
                    <p className="ai-verified-summary">{message.answer?.summary}</p>
                    {message.answer?.commentary && <p className="ai-gemini-commentary">{message.answer.commentary}</p>}
                  </div>
                </article>
              ))}
              {pending && <div className="ai-loading" role="status"><span className="ai-loading-dots"><i /><i /><i /></span><span>Calculating from RoadLens data and preparing an explanation…</span></div>}
            </div>

            {error && <div className="ai-error" role="alert"><strong>We couldn’t complete that request.</strong><span>{error}</span><button type="button" onClick={() => setError("")}>Dismiss</button></div>}

            <form className="ai-composer" onSubmit={handleSubmit}>
              <label htmlFor="ai-question">YOUR QUESTION</label>
              <div className="ai-composer-row">
                <textarea id="ai-question" value={question} onChange={(event) => setQuestion(event.target.value.slice(0, 1_000))} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submitQuestion(); } }} placeholder="Ask about counties, years, fatal crashes, or roadway classes…" maxLength={1_000} rows={2} disabled={pending} />
                <button type="submit" disabled={pending || question.trim().length < 3} aria-label="Send question"><span aria-hidden="true">↑</span></button>
              </div>
              <div className="ai-composer-foot"><span>Enter to submit · Shift + Enter for a new line</span><span>{question.length}/1,000</span></div>
            </form>
          </div>

          <aside className="ai-side-column">
            <section className="ai-suggestions panel">
              <div className="ai-side-title"><span className="eyebrow">START WITH A QUESTION</span><h2>Suggested analysis</h2><p>Choose a prompt to explore the verified dataset.</p></div>
              <div className="ai-suggestion-list">{suggestions.map((suggestion, index) => (
                <button type="button" key={suggestion} onClick={() => void submitQuestion(suggestion)} disabled={pending}>
                  <span>{String(index + 1).padStart(2, "0")}</span><span>{suggestion}</span><b aria-hidden="true">↗</b>
                </button>
              ))}</div>
            </section>
            <section className="ai-method-card panel">
              <span className="eyebrow">HOW ANSWERS ARE GROUNDED</span>
              <h2>Numbers come from RoadLens</h2>
              <p>County, yearly, and functional-class totals are prepared from the existing NHTSA FARS aggregates. The server performs arithmetic before Gemini receives the result.</p>
              <ul><li>Fatal crashes count cases; fatalities count people.</li><li>2020–2023 are Final FARS.</li><li>2024 is preliminary Annual Report File data.</li><li>Counts are not crash rates or individual risk.</li></ul>
              <a href="/#methodology">Review methodology & sources <span aria-hidden="true">↗</span></a>
            </section>
          </aside>
        </section>

        <footer className="ai-footer"><span>ROADLENS · GEORGIA ROAD SAFETY INTELLIGENCE</span><span>NHTSA FARS · 2020–2024</span><span>2024 PRELIMINARY ARF</span></footer>
      </main>
    </div>
  );
}
