"use client";

import { type FormEvent, useMemo, useState } from "react";
import type { CountyIntelligenceFacts } from "@/lib/county-intelligence";

type Props = { facts: CountyIntelligenceFacts; loading: boolean };
type CountyAnswer = { facts: CountyIntelligenceFacts; commentary: string; degraded: boolean; mode: "gemini" | "deterministic" | "degraded" };

const suggestions = [
  "What stands out about this county?",
  "Show the five-year story",
  "Compare with Georgia",
  "Explain roadway classifications",
  "Explain the limitations",
];
const number = (value: number) => new Intl.NumberFormat("en-US").format(value);

export default function CountyIntelligence({ facts: initialFacts, loading }: Props) {
  const [answer, setAnswer] = useState<CountyAnswer | null>(null);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const facts = answer?.facts ?? initialFacts;
  const maxClassCount = useMemo(() => Math.max(1, ...facts.roadwayClasses.map((row) => row.fatalCrashes)), [facts.roadwayClasses]);

  async function submit(value = question) {
    const text = value.trim();
    if (text.length < 3 || text.length > 1_000 || pending || loading) return;
    setPending(true);
    setError("");
    setQuestion("");
    try {
      const response = await fetch("/api/ai-overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          question: text,
          countyContext: {
            fips: initialFacts.county.fips,
            year: initialFacts.filters.year,
            roadwayClass: initialFacts.filters.roadwayClassCode,
          },
        }),
      });
      const result = await response.json() as CountyAnswer & { error?: string };
      if (!response.ok || !result.facts || typeof result.commentary !== "string") {
        throw new Error(response.ok ? "RoadLens could not prepare this analysis. Your verified figures remain available." : result.error || "RoadLens could not complete the request. Your verified figures remain available.");
      }
      setAnswer(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "RoadLens could not reach the analysis service. Your verified figures remain available.");
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  return (
    <section className="panel county-intelligence" aria-labelledby="county-intelligence-title">
      <header className="county-intelligence-header">
        <div className="county-intelligence-mark" aria-hidden="true">✳</div>
        <div className="county-intelligence-heading">
          <span className="eyebrow">ROADLENS INTELLIGENCE</span>
          <h2 id="county-intelligence-title">Insights generated from verified RoadLens data</h2>
          <p>Ask about {facts.county.name} County. RoadLens calculates the figures; Gemini can help interpret the patterns.</p>
        </div>
        <span className={"county-intelligence-status" + (answer?.mode !== "gemini" && answer ? " is-degraded" : "")}><i />{pending ? "PREPARING INSIGHT" : answer ? answer.mode === "gemini" ? "VERIFIED DATA · AI INTERPRETATION" : answer.mode === "deterministic" ? "VERIFIED DATA · RULE BASED" : "VERIFIED DATA · AI LIMITED" : "FARS GROUNDED"}</span>
      </header>

      <div className="county-intelligence-layout">
        <div className="county-intelligence-facts" aria-live="polite" aria-busy={loading}>
          <div className="county-intelligence-facts-title">
            <div><span className="eyebrow">VERIFIED ROADLENS DATA</span><h3>{facts.county.name} County · {facts.filters.yearLabel}</h3></div>
            <span>{facts.filters.roadwayClass}</span>
          </div>
          {loading ? <div className="county-intelligence-loading">Refreshing verified county and Georgia figures…</div> : (
            <>
              <div className="county-intelligence-counts">
                <article className="county-intelligence-count county-count-crashes"><span>COUNTY · FATAL CRASH CASES</span><strong>{number(facts.countyTotals.fatalCrashes)}</strong><small>Unique fatal crash records</small></article>
                <article className="county-intelligence-count county-count-fatalities"><span>COUNTY · FATALITIES</span><strong>{number(facts.countyTotals.fatalities)}</strong><small>People killed in those crashes</small></article>
                <article className="county-intelligence-count"><span>GEORGIA · FATAL CRASH CASES</span><strong>{number(facts.georgiaTotals.fatalCrashes)}</strong><small>Same year and roadway filter</small></article>
                <article className="county-intelligence-count"><span>GEORGIA · FATALITIES</span><strong>{number(facts.georgiaTotals.fatalities)}</strong><small>Same year and roadway filter</small></article>
              </div>
              <div className="county-intelligence-detail-grid">
                <div className="county-intelligence-trend">
                  <h4>County trend · all five years</h4>
                  <div className="county-intelligence-table-wrap">
                    <table>
                      <thead><tr><th>Year</th><th>Fatal crashes</th><th>Fatalities</th></tr></thead>
                      <tbody>{facts.trend.map((row) => <tr key={row.year}><th scope="row">{row.year}{row.year === 2024 ? <small>Preliminary ARF</small> : null}</th><td>{number(row.fatalCrashes)}</td><td>{number(row.fatalities)}</td></tr>)}</tbody>
                    </table>
                  </div>
                </div>
                <div className="county-intelligence-classes">
                  <h4>Roadway classes · all classes in selected period</h4>
                  {facts.roadwayClasses.length ? <ol>{facts.roadwayClasses.map((row, index) => <li key={String(row.code) + "-" + row.name}>
                    <span className="county-intelligence-rank">{String(index + 1).padStart(2, "0")}</span>
                    <span className="county-intelligence-class-name">{row.name}</span>
                    <span className="county-intelligence-track"><i style={{ width: Math.max(2, row.fatalCrashes / maxClassCount * 100) + "%" }} /></span>
                    <b>{number(row.fatalCrashes)}</b>
                  </li>)}</ol> : <p className="county-intelligence-empty">No roadway-class records are available for this period.</p>}
                </div>
              </div>
              <p className="county-intelligence-method">{facts.methodology.coverage} {facts.methodology.vintage2024} These are observed counts, not risk-adjusted rates; they do not establish causes or individual risk.</p>
            </>
          )}
        </div>

        <div className="county-intelligence-assistant">
          <div className="county-intelligence-questions">
            <span className="eyebrow">EXPLORE THIS COUNTY</span>
            <div className="county-intelligence-suggestions">{suggestions.map((item) => <button key={item} type="button" onClick={() => void submit(item)} disabled={pending || loading}>{item}<span aria-hidden="true">↗</span></button>)}</div>
          </div>
          <form className="county-intelligence-composer" onSubmit={onSubmit}>
            <label htmlFor="county-intelligence-question">ASK A FOLLOW-UP</label>
            <div><textarea id="county-intelligence-question" rows={3} maxLength={1_000} value={question} onChange={(event) => setQuestion(event.target.value.slice(0, 1_000))} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submit(); } }} placeholder="Ask a question about this county’s figures…" disabled={pending || loading} /><button type="submit" aria-label="Ask RoadLens Intelligence" disabled={pending || loading || question.trim().length < 3}>Ask <span aria-hidden="true">↑</span></button></div>
            <small>Enter to submit · Shift + Enter for a new line · {question.length}/1,000</small>
          </form>
          {pending && <div className="county-intelligence-pending" role="status"><span className="ai-loading-dots"><i /><i /><i /></span>Reviewing the verified county facts…</div>}
          {error && <div className="county-intelligence-error" role="alert"><b>Verified figures are still available.</b><span>{error}</span></div>}
          {answer && <article className={"county-intelligence-interpretation" + (answer.mode !== "gemini" ? " is-degraded" : "")} aria-live="polite">
            <span className="eyebrow">{answer.mode === "gemini" ? "ROADLENS INTELLIGENCE · AI INTERPRETATION" : answer.mode === "deterministic" ? "ROADLENS INTELLIGENCE · DATA LIMIT" : "DATA-ONLY RESPONSE"}</span>
            <p>{answer.commentary}</p>
            {answer.mode === "degraded" && <small>AI interpretation is temporarily unavailable. The verified figures above remain available.</small>}
          </article>}
        </div>
      </div>
    </section>
  );
}
