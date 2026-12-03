"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { CountyFeature, CountySummary, RoadLensResponse } from "@/lib/data";
import { summarizeFunctionalClasses } from "@/lib/functional-class";
import { useRouter } from "next/navigation";

const CountyMap = dynamic(() => import("@/components/CountyMap"), {
  ssr: false,
  loading: () => <div className="map-loading">Loading county boundaries…</div>,
});

const yearOptions = [2020, 2021, 2022, 2023, 2024];
const roadClassNames: Record<string, string> = {
  "1": "Interstate",
  "2": "Other Freeways and Expressways",
  "3": "Other Principal Arterial",
  "4": "Minor Arterial",
  "5": "Major Collector",
  "6": "Minor Collector",
  "7": "Local",
  "96": "Not in State Inventory",
  "98": "Not Reported",
  "99": "Unknown",
};

function number(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

function pct(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}

function CardIcon({ kind }: { kind: string }) {
  const glyphs: Record<string, string> = { crash: "↗", fatality: "✳", county: "⌖", location: "◎" };
  return <span aria-hidden="true" className={`metric-icon metric-icon-${kind}`}>{glyphs[kind]}</span>;
}

function SectionTitle({ kicker, title, detail }: { kicker: string; title: string; detail: string }) {
  return <div className="section-title"><div><span className="eyebrow">{kicker}</span><h2>{title}</h2></div><p>{detail}</p></div>;
}

export default function Dashboard() {
  const router = useRouter();
  const [year, setYear] = useState("all");
  const [county, setCounty] = useState("all");
  const [roadClass, setRoadClass] = useState("all");
  const [mapMetric, setMapMetric] = useState<"fatal_crashes" | "fatalities">("fatal_crashes");
  const [data, setData] = useState<RoadLensResponse | null>(null);
  const [boundaries, setBoundaries] = useState<CountyFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedYear = params.get("year");
    if (requestedYear === "all" || yearOptions.includes(Number(requestedYear))) setYear(requestedYear ?? "all");
    const requestedClass = params.get("class");
    if (requestedClass === "all" || (requestedClass && Object.hasOwn(roadClassNames, requestedClass))) setRoadClass(requestedClass);
  }, []);

  const loadMetrics = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ year, county, class: roadClass });
      const response = await fetch(`/api/metrics?${params}`, { signal, cache: "no-store" });
      if (!response.ok) throw new Error("The selected FARS summary could not be loaded.");
      setData(await response.json() as RoadLensResponse);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError(cause instanceof Error ? cause.message : "Data could not be loaded.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [year, county, roadClass]);

  useEffect(() => {
    const controller = new AbortController();
    void loadMetrics(controller.signal);
    return () => controller.abort();
  }, [loadMetrics]);

  useEffect(() => {
    let active = true;
    fetch("/geo/georgia-counties.geojson")
      .then((response) => {
        if (!response.ok) throw new Error("County boundary file unavailable");
        return response.json();
      })
      .then((collection) => { if (active) setBoundaries(collection.features as CountyFeature[]); })
      .catch(() => { if (active) setError("The county boundary layer could not be loaded."); });
    return () => { active = false; };
  }, []);

  const currentCountyName = useMemo(() =>
    county === "all" ? "All Georgia counties" : data?.county_options.find((item) => item.county_fips === county)?.county_name ?? "Selected county",
  [county, data]);

  const selectedPeriod = year === "all" ? "2020–2024" : year;
  const selectedRoadClass = roadClass === "all"
    ? "All roadway classifications"
    : roadClassNames[roadClass] ?? "Selected roadway classification";

  const rankedCounties = useMemo(() => data?.counties
    .filter((item) => item.fatal_crashes > 0)
    .sort((a, b) => b.fatal_crashes - a.fatal_crashes || a.county_name.localeCompare(b.county_name))
    .slice(0, 8).reverse() ?? [], [data]);

  const classRows = useMemo(() => summarizeFunctionalClasses(data?.functional_classes ?? []), [data]);

  const openCountyExplorer = useCallback((fips: string) => {
    const params = new URLSearchParams({ year, class: roadClass });
    router.push(`/county/${fips}?${params.toString()}`);
  }, [router, year, roadClass]);
  const clearFilters = () => { setYear("all"); setCounty("all"); setRoadClass("all"); };

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="RoadLens overview">
          <span className="brand-mark"><span /></span>
          <span><strong>RoadLens</strong><small>GEORGIA SAFETY INTELLIGENCE</small></span>
        </a>
        <div className="side-divider" />
        <span className="nav-label">WORKSPACE</span>
        <nav className="side-nav" aria-label="Main navigation">
          <a className="nav-link active" href="#overview"><span className="nav-glyph">◫</span>Overview</a>
          <a className="nav-link" href="#county-explorer"><span className="nav-glyph">⌖</span>County explorer</a>
          <a className="nav-link" href="/3d-explorer"><span className="nav-glyph" aria-hidden="true">◉</span>3D Explorer</a>
          <a className="nav-link" href="#roadway-analysis"><span className="nav-glyph">≋</span>Roadway analysis</a>
          <a className="nav-link" href="#methodology"><span className="nav-glyph">ⓘ</span>Methodology & sources</a>
          <a className="nav-link" href="/ai-overview"><span className="nav-glyph" aria-hidden="true">✳</span>AI Overview</a>
        </nav>
        <div className="mobile-ai-links">
          <a className="mobile-explorer-link" href="/3d-explorer"><span aria-hidden="true">◉</span>3D Explorer</a>
          <a className="mobile-explorer-link mobile-ai-link" href="/ai-overview"><span aria-hidden="true">✳</span>AI Overview</a>
        </div>
        <div className="sidebar-bottom">
          <div className="source-badge"><span className="status-dot" /><div><strong>Verified source</strong><span>NHTSA FARS · 2020–2024</span></div></div>
          <p>Fatal crash records only.<br />Counts are not risk-adjusted rates.</p>
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumb"><span>GEORGIA</span><b>/</b><strong>ROAD SAFETY INTELLIGENCE</strong></div>
          <div className="topbar-meta"><span className="live-dot" /> DATA THROUGH 2024 <i /> UPDATED NOV 30, 2026</div>
        </header>

        <section className="hero-block">
          <div className="hero-copy"><div className="hero-overline"><span>FARS ANALYTICS</span><span className="hero-line" /></div>
            <h1>Explore fatal crashes<br /><em>across Georgia.</em></h1>
            <p>RoadLens brings Georgia’s fatal-crash records into one place to help you examine where and when fatal crashes occurred. Compare observed counts by county, year, and roadway classification.</p>
            <p className="hero-scope-note"><span aria-hidden="true">i</span> FARS covers fatal crashes only. Counts are not risk-adjusted rates.</p>
          </div>
          <div className="hero-aside">
            <div className="scope-tag"><span className="scope-icon">GA</span><span><b>Georgia</b><small>159 counties · 2020–2024</small></span></div>
            <div className="prelim-note"><span className="note-bar" /><div><b>2024 is preliminary</b><small>Annual Report File (ARF); subject to revision.</small></div></div>
          </div>
        </section>

        <section className="filter-panel" aria-label="Dashboard filters">
          <div className="filter-heading"><span className="filter-icon">☷</span><div><b>Explore the data</b><small>Filters update every summary and visualization</small></div></div>
          <div className={`filter-control${year !== "all" ? " is-active" : ""}`}><label htmlFor="year-filter">YEAR</label><select id="year-filter" value={year} onChange={(event) => setYear(event.target.value)}><option value="all">All years · 2020–24</option>{yearOptions.map((item) => <option key={item} value={item}>{item}{item === 2024 ? " · preliminary" : ""}</option>)}</select></div>
          <div className={`filter-control${county !== "all" ? " is-active" : ""}`}><label htmlFor="county-filter">COUNTY</label><select id="county-filter" value={county} onChange={(event) => setCounty(event.target.value)}><option value="all">All Georgia counties</option>{data?.county_options.map((item) => <option key={item.county_fips} value={item.county_fips}>{item.county_name}</option>)}</select></div>
          <div className={`filter-control${roadClass !== "all" ? " is-active" : ""}`}><label htmlFor="class-filter">ROADWAY CLASS</label><select id="class-filter" value={roadClass} onChange={(event) => setRoadClass(event.target.value)}><option value="all">All classifications</option>{[
            ["1", "Interstate"], ["2", "Other Freeways and Expressways"], ["3", "Other Principal Arterial"], ["4", "Minor Arterial"], ["5", "Major Collector"], ["6", "Minor Collector"], ["7", "Local"], ["96", "Not in State Inventory"], ["98", "Not Reported"], ["99", "Unknown"],
          ].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <button className="reset-button" type="button" onClick={clearFilters} disabled={year === "all" && county === "all" && roadClass === "all"}>Reset</button>
        </section>

        {year === "2024" && <div className="inline-vintage"><span>PRELIMINARY DATA</span> 2024 counts use NHTSA's Annual Report File (ARF), not final FARS.</div>}
        {error && <div className="error-banner" role="alert">{error} <button onClick={() => void loadMetrics()}>Retry</button></div>}

        <div className="dashboard-scope" aria-live="polite">
          <span className="scope-indicator" />
          <span className="dashboard-scope-copy"><b>{county === "all" ? "STATEWIDE VIEW" : "COUNTY VIEW"}</b> {currentCountyName} <i>·</i> {selectedPeriod} <i>·</i> {selectedRoadClass}</span>
          {county !== "all" && <button type="button" onClick={() => setCounty("all")} aria-label={`Clear ${currentCountyName} county selection`}>Clear county selection <span aria-hidden="true">×</span></button>}
        </div>

        <section className="metrics-grid" aria-label="Selected data summary" aria-busy={loading}>
          <article className="metric-card metric-primary"><div className="metric-card-top"><span>FATAL CRASHES</span><CardIcon kind="crash" /></div><strong>{data ? number(data.totals.fatal_crashes) : "—"}</strong><p>Unique fatal crash cases</p><span className="metric-foot">CASE COUNT <b>↗</b></span></article>
          <article className="metric-card"><div className="metric-card-top"><span>FATALITIES</span><CardIcon kind="fatality" /></div><strong>{data ? number(data.totals.fatalities) : "—"}</strong><p>People killed in these crashes</p><span className="metric-foot">PERSON COUNT <b>↗</b></span></article>
          <article className="metric-card"><div className="metric-card-top"><span>COUNTIES WITH CASES</span><CardIcon kind="county" /></div><strong>{data ? number(data.totals.counties_with_cases) : "—"}<small className="metric-denom">/ 159</small></strong><p>Counties represented in selection</p><span className="metric-foot">GEOGRAPHIC COVERAGE <b>↗</b></span></article>
          <article className="metric-card"><div className="metric-card-top"><span>VALID LOCATIONS</span><CardIcon kind="location" /></div><strong>{data ? pct(data.totals.location_coverage) : "—"}</strong><p>{data ? `${number(data.totals.mapped_crashes)} of ${number(data.totals.fatal_crashes)} cases mappable` : "Validated Georgia coordinates"}</p><span className="metric-foot">COORDINATE COVERAGE <b>↗</b></span></article>
        </section>

        <section className="viz-grid" aria-busy={loading}>
          <article className="panel county-panel" id="county-explorer">
            <div className="map-heading"><SectionTitle kicker="COUNTY EXPLORER" title="Explore Georgia" detail={currentCountyName} />
              <div className="map-actions"><span className={`map-scope-badge${county === "all" ? " statewide" : " county-selected"}`}>{county === "all" ? "STATEWIDE" : "SELECTED COUNTY"}</span><div className="segmented" role="group" aria-label="Map measure"><button aria-pressed={mapMetric === "fatal_crashes"} className={mapMetric === "fatal_crashes" ? "selected" : ""} onClick={() => setMapMetric("fatal_crashes")}>Fatal crashes</button><button aria-pressed={mapMetric === "fatalities"} className={mapMetric === "fatalities" ? "selected" : ""} onClick={() => setMapMetric("fatalities")}>Fatalities</button></div></div>
            </div>
            <p className="map-instruction">Select a county to update the KPIs and trend below. Select it again or clear the selection to return statewide.</p>
            <div className="map-frame">{boundaries.length && data ? <CountyMap features={boundaries} counties={data.counties} selectedCounty={county} metric={mapMetric} onSelectCounty={openCountyExplorer} /> : <div className="map-loading">{loading ? "Preparing county map…" : "County boundaries unavailable"}</div>}</div>
            <div className="map-legend"><span>FEWER</span><i className="legend-step s1" /><i className="legend-step s2" /><i className="legend-step s3" /><i className="legend-step s4" /><span>MORE {mapMetric === "fatal_crashes" ? "CRASHES" : "FATALITIES"}</span><span className="no-data-key"><i />No selected-period cases</span></div>
            <div className="map-note"><b>Observed counts only.</b> Map colors compare reported fatal-crash cases or fatalities; they do not measure crash rates or roadway risk.</div>
            <details className="county-data-table">
              <summary>View county values as a table</summary>
              <div className="county-table-scroll">
                <table>
                  <caption>County totals for the selected filters</caption>
                  <thead><tr><th scope="col">County</th><th scope="col">Fatal crashes</th><th scope="col">Fatalities</th></tr></thead>
                  <tbody>{data?.counties.map((item) => <tr key={item.county_fips}><th scope="row">{item.county_name}</th><td>{number(item.fatal_crashes)}</td><td>{number(item.fatalities)}</td></tr>)}</tbody>
                </table>
              </div>
            </details>
          </article>

          <article className="panel trend-panel">
            <SectionTitle kicker="FIVE-YEAR VIEW" title="Fatal crashes & fatalities" detail="Year-by-year counts for the current selection" />
            <div className="chart-legend"><span><i className="legend-swatch crashes" />Fatal crashes <small>(cases)</small></span><span><i className="legend-swatch fatalities" />Fatalities <small>(people)</small></span><span className="chart-units">OBSERVED COUNTS</span></div>
            <div className="chart-wrap trend-chart">
              {data?.yearly.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.yearly} margin={{ top: 8, right: 14, left: 0, bottom: 8 }} barGap={7}>
                <CartesianGrid vertical={false} stroke="#e7ecee" strokeDasharray="3 5" />
                <XAxis dataKey="year" tickFormatter={(value) => Number(value) === 2024 ? "2024*" : String(value)} tickLine={false} axisLine={false} height={42} label={{ value: "Crash year", position: "insideBottom", offset: 3, fill: "#6e8085", fontSize: 11 }} tick={{ fill: "#61757a", fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} width={60} tick={{ fill: "#61757a", fontSize: 11 }} tickFormatter={(value: number) => number(value)} label={{ value: "Count", angle: -90, position: "insideLeft", fill: "#6e8085", fontSize: 11 }} />
                <Tooltip formatter={(value, name) => [number(Number(value)), name === "fatal_crashes" ? "Fatal crashes · cases" : "Fatalities · people"]} labelFormatter={(value, payload) => `${value}${payload?.[0]?.payload?.data_vintage?.includes("preliminary") ? " · preliminary ARF" : " · final FARS"}`} contentStyle={{ border: "1px solid #d5e0e0", borderRadius: 8, boxShadow: "0 12px 30px #22334420", color: "#304950", fontSize: 12, padding: "9px 12px" }} labelStyle={{ color: "#52696f", fontWeight: 750, marginBottom: 4 }} />
                <Bar name="fatal_crashes" dataKey="fatal_crashes" fill="#2d696a" radius={[5, 5, 0, 0]} maxBarSize={38} />
                <Bar name="fatalities" dataKey="fatalities" fill="#d99a54" radius={[5, 5, 0, 0]} maxBarSize={38} />
              </BarChart></ResponsiveContainer> : <EmptyChart loading={loading} />}
            </div>
            <div className="chart-footnote"><span className="small-dot" />Fatal crashes count cases; fatalities count people. *2024 is preliminary ARF.</div>
          </article>
        </section>

        <section className="analysis-grid" id="roadway-analysis">
          <article className="panel analysis-panel">
            <SectionTitle kicker="COUNTY COMPARISON" title="Most fatal crashes" detail={county === "all" ? "Top counties in the current selection" : "Selected county"} />
            <div className="chart-wrap rank-chart">
              {rankedCounties.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={rankedCounties} layout="vertical" margin={{ top: 0, right: 16, left: 2, bottom: 0 }}>
                <CartesianGrid horizontal={false} stroke="#e8edee" strokeDasharray="3 5" />
                <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: "#899699", fontSize: 10 }} />
                <YAxis type="category" dataKey="county_name" width={100} tickLine={false} axisLine={false} tick={{ fill: "#506169", fontSize: 11 }} />
                <Tooltip formatter={(value, name) => [number(Number(value)), name === "fatal_crashes" ? "Fatal crashes" : "Fatalities"]} contentStyle={{ border: "1px solid #e1e8e9", borderRadius: 10 }} />
                <Bar dataKey="fatal_crashes" name="fatal_crashes" fill="#2d696a" radius={[0, 5, 5, 0]} maxBarSize={19} onClick={(entry) => { const fips = (entry as unknown as { payload?: { county_fips?: string } }).payload?.county_fips; if (fips) openCountyExplorer(fips); }} cursor="pointer">
                  {rankedCounties.map((item) => <Cell key={item.county_fips} fill={item.county_fips === county ? "#d99650" : "#2d696a"} />)}
                </Bar>
              </BarChart></ResponsiveContainer> : <EmptyChart loading={loading} />}
            </div>
            <div className="panel-note">County totals reflect observed FARS cases. County selection is also available above and on the map.</div>
          </article>

          <article className="panel analysis-panel class-panel">
            <SectionTitle kicker="ROADWAY CLASSIFICATION" title="Where crashes occur" detail="Functional system at crash location" />
            <div className="class-list">
              {classRows.map((item, index) => {
                const maximum = classRows[0]?.fatal_crashes || 1;
                return <div className="class-row" key={`${item.code}-${item.name}`}>
                  <div className="class-row-label"><span className="class-rank">{String(index + 1).padStart(2, "0")}</span><span>{item.name}<small>{item.code === null ? "Source code not reported" : `FARS code ${item.code}`}</small></span></div>
                  <div className="class-meter"><i style={{ width: `${Math.max(2, item.fatal_crashes / maximum * 100)}%` }} /></div>
                  <div className="class-count"><b>{number(item.fatal_crashes)}</b><small>crashes</small></div>
                </div>;
              })}
              {!classRows.length && <EmptyChart loading={loading} />}
            </div>
            <div className="panel-note">Each crash appears once in its coded roadway class. Fatalities remain a separate measure.</div>
          </article>
        </section>

        <section className="methodology panel" id="methodology">
          <div className="methodology-head"><div><span className="eyebrow">TRANSPARENT BY DESIGN</span><h2>Methodology & data sources</h2><p>Every figure is traceable to a public annual source and a documented transformation.</p></div><span className="method-pill"><i /> SOURCED DATA</span></div>
          <div className="method-columns">
            <div className="method-item"><span className="method-number">01</span><div><h3>What FARS includes</h3><p>A census of qualifying fatal motor-vehicle crashes on public trafficways. It does not include all reported crashes or nonfatal injury crashes. One record is one fatal crash; the FATALS field gives people killed in that case.</p><a href="https://www.nhtsa.gov/crash-data-systems/fatality-analysis-reporting-system" target="_blank" rel="noreferrer">NHTSA FARS definition ↗</a></div></div>
            <div className="method-item"><span className="method-number">02</span><div><h3>Files & processing</h3><p>Official NHTSA national CSV archives, 2020–2024. Georgia records are filtered by state code, keyed by year and case ID, and aggregated by county FIPS, year, and roadway functional class.</p><a href="https://www.nhtsa.gov/file-downloads?p=nhtsa%2Fdownloads%2FFARS%2F" target="_blank" rel="noreferrer">NHTSA annual file archive ↗</a></div></div>
            <div className="method-item"><span className="method-number">03</span><div><h3>Coverage & limitations</h3><p>Years 2020–2023 are Final FARS. 2024 is preliminary ARF. One 2023 coordinate is invalid and excluded from mapping, not counts. County totals are raw counts and are not exposure-adjusted crash rates.</p><a href="https://www.nhtsa.gov/resources-guide/glossary-highway-safety-terms-and-definitions" target="_blank" rel="noreferrer">NHTSA ARF definition ↗</a></div></div>
          </div>
          <div className="method-footer"><span>BOUNDARIES</span><p>U.S. Census Bureau 2025 Cartographic Boundary File, 1:500,000. County matching uses 5-digit GEOID/FIPS.</p><a href="https://www2.census.gov/geo/tiger/GENZ2025/" target="_blank" rel="noreferrer">Census boundary download ↗</a></div>
        </section>
        <footer className="page-footer"><span>ROADLENS <b>·</b> GEORGIA ROAD SAFETY INTELLIGENCE</span><span>Source data retrieved November 30, 2026</span><a href="/docs/FARS_VALIDATION.md">View full validation report ↗</a></footer>
      </main>
    </div>
  );
}

function EmptyChart({ loading }: { loading: boolean }) {
  return <div className="empty-chart">{loading ? <><span className="loader" />Updating selection…</> : "No records match these filters."}</div>;
}
