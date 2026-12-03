"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RoadLensResponse } from "@/lib/data";
import { summarizeFunctionalClasses } from "@/lib/functional-class";
import CountyIntelligence from "@/components/CountyIntelligence";
import type { CountyIntelligenceFacts } from "@/lib/county-intelligence";

const YEARS = [2020, 2021, 2022, 2023, 2024];
const ROAD_CLASSES = [
  ["1", "Interstate"], ["2", "Other Freeways and Expressways"], ["3", "Other Principal Arterial"],
  ["4", "Minor Arterial"], ["5", "Major Collector"], ["6", "Minor Collector"], ["7", "Local"],
  ["96", "Not in State Inventory"], ["98", "Not Reported"], ["99", "Unknown"],
] as const;
const roadClassName = (value: string) => ROAD_CLASSES.find(([code]) => code === value)?.[1] ?? "All classifications";
const formatNumber = (value: number) => new Intl.NumberFormat("en-US").format(value);
const vintageFor = (year: number) => year === 2024 ? "Annual Report File (preliminary)" : "Final FARS";

type Props = {
  countyFips: string;
  countyName: string;
  initialYear: string;
  initialClass: string;
};

async function getMetrics(county: string, year: string, roadClass: string, signal: AbortSignal) {
  const query = new URLSearchParams({ county, year, class: roadClass });
  const response = await fetch(`/api/metrics?${query}`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("County or statewide FARS data could not be loaded.");
  return response.json() as Promise<RoadLensResponse>;
}

function DashboardNav({ dashboardHref }: { dashboardHref: string }) {
  return (
    <aside className="sidebar county-sidebar">
      <Link className="brand" href={dashboardHref} aria-label="RoadLens Dashboard">
        <span className="brand-mark"><span /></span>
        <span><strong>RoadLens</strong><small>GEORGIA SAFETY INTELLIGENCE</small></span>
      </Link>
      <div className="side-divider" />
      <span className="nav-label">WORKSPACE</span>
      <nav className="side-nav" aria-label="Main navigation">
        <Link className="nav-link" href={dashboardHref}><span className="nav-glyph" aria-hidden="true">◫</span>Overview</Link>
        <a className="nav-link active" href="#county-summary" aria-current="page"><span className="nav-glyph" aria-hidden="true">⌖</span>County explorer</a>
        <Link className="nav-link" href="/3d-explorer"><span className="nav-glyph" aria-hidden="true">◉</span>3D Explorer</Link>
        <Link className="nav-link" href={`${dashboardHref}#roadway-analysis`}><span className="nav-glyph" aria-hidden="true">≋</span>Roadway analysis</Link>
        <Link className="nav-link" href={`${dashboardHref}#methodology`}><span className="nav-glyph" aria-hidden="true">ⓘ</span>Methodology & sources</Link>
        <Link className="nav-link" href="/ai-overview"><span className="nav-glyph" aria-hidden="true">✳</span>AI Overview</Link>
      </nav>
      <details className="county-mobile-menu">
        <summary aria-label="Open RoadLens navigation">Menu <span aria-hidden="true">☰</span></summary>
        <nav aria-label="Mobile navigation">
          <Link href={dashboardHref}><span aria-hidden="true">◫</span>Dashboard</Link>
          <a href="#county-summary" aria-current="page"><span aria-hidden="true">⌖</span>County Explorer</a>
          <Link href="/3d-explorer"><span aria-hidden="true">◉</span>3D Explorer</Link>
          <Link href={`${dashboardHref}#roadway-analysis`}><span aria-hidden="true">≋</span>Roadway Analysis</Link>
          <Link href={`${dashboardHref}#methodology`}><span aria-hidden="true">ⓘ</span>Methodology & Sources</Link>
          <Link href="/ai-overview"><span aria-hidden="true">✳</span>AI Overview</Link>
        </nav>
      </details>
      <div className="sidebar-bottom">
        <div className="source-badge"><span className="status-dot" /><div><strong>Verified source</strong><span>NHTSA FARS · 2020–2024</span></div></div>
        <p>Fatal crash records only.<br />Counts are not risk-adjusted rates.</p>
      </div>
    </aside>
  );
}

export default function CountyExplorer({ countyFips, countyName, initialYear, initialClass }: Props) {
  const router = useRouter();
  const [year, setYear] = useState(initialYear);
  const [roadClass, setRoadClass] = useState(initialClass);
  const [countyTrend, setCountyTrend] = useState<RoadLensResponse | null>(null);
  const [countyCurrent, setCountyCurrent] = useState<RoadLensResponse | null>(null);
  const [statewideCurrent, setStatewideCurrent] = useState<RoadLensResponse | null>(null);
  const [countyClassDistribution, setCountyClassDistribution] = useState<RoadLensResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const dashboardHref = useMemo(() => {
    const query = new URLSearchParams({ year, class: roadClass });
    return `/?${query.toString()}`;
  }, [year, roadClass]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const load = async () => {
      try {
        const [trend, current, statewide, classDistribution] = await Promise.all([
          getMetrics(countyFips, "all", roadClass, controller.signal),
          year === "all" ? Promise.resolve(null) : getMetrics(countyFips, year, roadClass, controller.signal),
          getMetrics("all", year, roadClass, controller.signal),
          getMetrics(countyFips, year, "all", controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setCountyTrend(trend);
        setCountyCurrent(current ?? trend);
        setStatewideCurrent(statewide);
        setCountyClassDistribution(classDistribution);
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setCountyTrend(null);
        setCountyCurrent(null);
        setStatewideCurrent(null);
        setCountyClassDistribution(null);
        setError(cause instanceof Error ? cause.message : "County data could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [countyFips, year, roadClass]);

  useEffect(() => {
    const query = new URLSearchParams({ year, class: roadClass });
    router.replace(`/county/${countyFips}?${query.toString()}`, { scroll: false });
  }, [countyFips, year, roadClass, router]);

  const trendRows = useMemo(() => YEARS.map((itemYear) => {
    const row = countyTrend?.yearly.find((item) => item.year === itemYear);
    return {
      year: itemYear,
      fatal_crashes: row?.fatal_crashes ?? 0,
      fatalities: row?.fatalities ?? 0,
      data_vintage: row?.data_vintage ?? vintageFor(itemYear),
    };
  }), [countyTrend]);
  const classRows = useMemo(() => summarizeFunctionalClasses(countyCurrent?.functional_classes ?? []), [countyCurrent]);
  const intelligenceClassRows = useMemo(() => summarizeFunctionalClasses(countyClassDistribution?.functional_classes ?? []), [countyClassDistribution]);
  const maximumClassCount = Math.max(1, ...classRows.map((row) => row.fatal_crashes));
  const periodLabel = year === "all" ? "2020–2024" : year;
  const selectedVintage = year === "all" ? "2020–2023 Final FARS · 2024 preliminary ARF" : vintageFor(Number(year));
  const intelligenceFacts = useMemo<CountyIntelligenceFacts>(() => ({
    county: { fips: countyFips, name: countyName },
    filters: {
      year,
      yearLabel: year === "all" ? "2020–2024" : year,
      roadwayClass: roadClass === "all" ? "All roadway classifications" : roadClassName(roadClass),
      roadwayClassCode: roadClass,
    },
    countyTotals: {
      fatalCrashes: countyCurrent?.totals.fatal_crashes ?? 0,
      fatalities: countyCurrent?.totals.fatalities ?? 0,
    },
    georgiaTotals: {
      fatalCrashes: statewideCurrent?.totals.fatal_crashes ?? 0,
      fatalities: statewideCurrent?.totals.fatalities ?? 0,
    },
    trendScope: "County trend across all five years, restricted to the selected roadway-class filter.",
    trend: trendRows.map((row) => ({
      year: row.year,
      vintage: row.data_vintage,
      fatalCrashes: row.fatal_crashes,
      fatalities: row.fatalities,
      fatalCrashChangeFromPriorYear: null,
    })),
    roadwayClassesScope: "Selected year or period, all roadway classifications regardless of the selected roadway-class filter.",
    roadwayClasses: intelligenceClassRows.map((row) => ({
      code: row.code,
      name: row.name,
      fatalCrashes: row.fatal_crashes,
      fatalities: row.fatalities,
    })),
    methodology: {
      coverage: "NHTSA FARS records fatal crashes only; one fatal-crash case is distinct from the number of people killed.",
      vintage2024: "2020–2023 are Final FARS. 2024 is preliminary Annual Report File (ARF) data and may be revised.",
      limitation: "Observed counts are not risk-adjusted rates and do not establish causes or individual risk. Compatible traffic exposure, vehicle-miles traveled, population, and roadway-mileage denominators are not included.",
    },
  }), [countyFips, countyName, year, roadClass, countyCurrent, statewideCurrent, trendRows, intelligenceClassRows]);

  return (
    <div className="app-frame">
      <DashboardNav dashboardHref={dashboardHref} />
      <main className="main-content county-explorer-main" id="county-summary">
        <header className="topbar">
          <div className="breadcrumb"><span>GEORGIA</span><b>/</b><strong>COUNTY INTELLIGENCE</strong></div>
          <div className="topbar-meta"><span className="live-dot" /> GEORGIA COUNTY PROFILE</div>
        </header>

        <section className="county-page-heading">
          <div>
            <Link className="county-back-link" href={dashboardHref}>← Back to Dashboard</Link>
            <div className="hero-overline"><span>COUNTY INTELLIGENCE</span><span className="hero-line" /></div>
            <div className="county-title-line"><h1>{countyName} County</h1><span className="county-view-badge">COUNTY-SPECIFIC VIEW</span></div>
            <p>County-specific fatal-crash patterns compared with Georgia under the same year and roadway-class filters.</p>
          </div>
          <div className="county-heading-meta"><span className="scope-icon">GA</span><div><b>Georgia</b><small>County FIPS {countyFips} · 159 counties statewide</small></div></div>
        </section>

        <section className="county-filter-panel" aria-label="County Explorer filters">
          <div className="county-filter-intro"><span className="eyebrow">ANALYSIS FILTERS</span><p>Selections apply to county and matching statewide values. Trend retains all five years.</p></div>
          <div className={`filter-control${year !== "all" ? " is-active" : ""}`}><label htmlFor="county-year">YEAR / PERIOD</label><select id="county-year" value={year} onChange={(event) => setYear(event.target.value)}><option value="all">All years · 2020–2024</option>{YEARS.map((item) => <option key={item} value={item}>{item}{item === 2024 ? " · preliminary ARF" : " · Final FARS"}</option>)}</select></div>
          <div className={`filter-control${roadClass !== "all" ? " is-active" : ""}`}><label htmlFor="county-road-class">ROADWAY CLASS</label><select id="county-road-class" value={roadClass} onChange={(event) => setRoadClass(event.target.value)}><option value="all">All classifications</option>{ROAD_CLASSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <button className="county-filter-reset" type="button" disabled={year === "all" && roadClass === "all"} onClick={() => { setYear("all"); setRoadClass("all"); }}>Reset filters</button>
        </section>
        {error && <div className="error-banner" role="alert">{error} <button type="button" onClick={() => router.refresh()}>Retry</button></div>}

        <div className="dashboard-scope county-dashboard-scope" aria-live="polite"><span className="scope-indicator" /><span className="dashboard-scope-copy"><b>COUNTY VIEW</b> {countyName} County <i>·</i> {periodLabel} <i>·</i> {roadClass === "all" ? "All roadway classifications" : roadClassName(roadClass)}</span><span className="county-vintage-label">{selectedVintage}</span></div>

        <div className="county-data-notice" role="note"><b>Data scope & interpretation</b><span>FARS includes fatal crashes only. 2020–2023 are final files; 2024 is preliminary ARF data and may be revised. Counts describe observed cases, not risk-adjusted safety rates or causes.</span></div>

        <section className="county-kpi-grid" aria-label={`${countyName} County counts`} aria-busy={loading}>
          <article className="county-kpi county-kpi-crashes"><span>FATAL CRASHES · CASES</span><strong>{countyCurrent ? formatNumber(countyCurrent.totals.fatal_crashes) : "—"}</strong><small>Unique fatal crash records for the selected period and roadway class.</small></article>
          <article className="county-kpi county-kpi-fatalities"><span>FATALITIES · PEOPLE</span><strong>{countyCurrent ? formatNumber(countyCurrent.totals.fatalities) : "—"}</strong><small>People killed in those fatal crashes. A separate measure from crash cases.</small></article>
        </section>

        <section className="panel county-state-context">
          <div className="section-title"><div><span className="eyebrow">COUNTY VS GEORGIA</span><h2>Same filters, different geography</h2></div><p>{periodLabel} · {roadClass === "all" ? "all roadway classes" : roadClassName(roadClass)}</p></div>
          <div className="county-state-grid">
            <div><span>{countyName.toUpperCase()} COUNTY</span><small>Fatal-crash cases</small><strong>{countyCurrent ? formatNumber(countyCurrent.totals.fatal_crashes) : "—"}</strong><small>Fatalities: {countyCurrent ? formatNumber(countyCurrent.totals.fatalities) : "—"}</small></div>
            <div><span>GEORGIA STATEWIDE</span><small>Fatal-crash cases</small><strong>{statewideCurrent ? formatNumber(statewideCurrent.totals.fatal_crashes) : "—"}</strong><small>Fatalities: {statewideCurrent ? formatNumber(statewideCurrent.totals.fatalities) : "—"}</small></div>
          </div>
          <p className="county-context-caveat">Statewide totals include this county. These are observed counts with matching filters, not risk-adjusted comparisons. FARS does not provide compatible traffic exposure, vehicle-miles traveled, population, or roadway-mileage denominators here.</p>
        </section>

        <section className="panel county-trend-panel">
            <div className="section-title"><div><span className="eyebrow">FIVE-YEAR COUNTY TREND</span><h2>Fatal crashes & fatalities</h2></div><p>{countyName} County · {roadClass === "all" ? "all roadway classes" : roadClassName(roadClass)}</p></div>
            <div className="county-chart-legend"><span><i className="legend-swatch crashes" />Fatal crashes <small>(cases)</small></span><span><i className="legend-swatch fatalities" />Fatalities <small>(people)</small></span><span className="chart-units">OBSERVED COUNTS</span></div>
            <div className="county-trend-chart" role="img" aria-label={`${countyName} County fatal-crash cases and fatalities from 2020 through 2024`}>
              {countyTrend ? <ResponsiveContainer width="100%" height="100%"><BarChart data={trendRows} margin={{ top: 12, right: 20, left: 3, bottom: 8 }} barGap={8}>
                <CartesianGrid vertical={false} stroke="#e7ecee" strokeDasharray="3 5" />
                <XAxis dataKey="year" tickFormatter={(value) => Number(value) === 2024 ? "2024*" : String(value)} tickLine={false} axisLine={false} tick={{ fill: "#61757a", fontSize: 12 }} />
                <YAxis allowDecimals={false} width={58} tickLine={false} axisLine={false} tick={{ fill: "#61757a", fontSize: 11 }} tickFormatter={(value: number) => formatNumber(value)} />
                <Tooltip formatter={(value, name) => [formatNumber(Number(value)), name === "fatal_crashes" ? "Fatal crashes · cases" : "Fatalities · people"]} labelFormatter={(value, payload) => `${value}${payload?.[0]?.payload?.data_vintage?.includes("preliminary") ? " · preliminary ARF" : " · Final FARS"}`} contentStyle={{ border: "1px solid #d5e0e0", borderRadius: 8, boxShadow: "0 12px 30px #22334420", color: "#304950", fontSize: 12, padding: "9px 12px" }} labelStyle={{ color: "#52696f", fontWeight: 750, marginBottom: 4 }} />
                {year !== "all" && <ReferenceLine x={Number(year)} stroke="#c88745" strokeDasharray="4 4" />}
                <Bar dataKey="fatal_crashes" name="fatal_crashes" fill="#2d696a" radius={[5, 5, 0, 0]} maxBarSize={44} />
                <Bar dataKey="fatalities" name="fatalities" fill="#d99a54" radius={[5, 5, 0, 0]} maxBarSize={44} />
              </BarChart></ResponsiveContainer> : <div className="empty-chart">{loading ? <><span className="loader" />Loading county trend…</> : "No trend records are available for this filter."}</div>}
            </div>
            <p className="county-panel-note">* 2024 uses preliminary Annual Report File (ARF) data. Counts describe observed fatal crashes and fatalities; they are not rates.</p>
        </section>

        <section className="panel county-class-panel">
            <div className="section-title"><div><span className="eyebrow">ROADWAY BREAKDOWN</span><h2>Functional classification</h2></div><p>{periodLabel}{year === "2024" ? " · preliminary" : ""}</p></div>
            <p className="county-class-intro">Observed fatal-crash cases in {countyName} County by the FARS roadway functional-class field. Ranked by count; no risk or safety inference.</p>
            {classRows.length ? <div className="county-class-list">{classRows.map((row, index) => <div className="county-class-row" key={`${row.code}-${row.name}`}>
              <div className="county-class-label"><span>{String(index + 1).padStart(2, "0")}</span><div><b>{row.name}</b><small>{row.code === null ? "Source code missing" : `FARS code ${row.code}`}</small></div></div>
              <div className="county-class-track" aria-hidden="true"><i style={{ width: `${Math.max(2, row.fatal_crashes / maximumClassCount * 100)}%` }} /></div>
              <strong>{formatNumber(row.fatal_crashes)}<small>cases</small></strong>
            </div>)}</div> : <div className="county-class-empty">{loading ? "Loading roadway-class records…" : "No fatal-crash records match the selected year and class filters."}</div>}
            <p className="county-panel-note">Breakdown of observed fatal-crash cases by the FARS roadway functional-class field. Counts do not imply relative risk.</p>
        </section>

        <CountyIntelligence key={`${countyFips}-${year}-${roadClass}`} facts={intelligenceFacts} loading={loading || !countyCurrent || !statewideCurrent || !countyClassDistribution} />

        <section className="county-method panel" id="county-methodology">
          <div><span className="eyebrow">DATA & METHOD</span><h2>How to read this county view</h2><p>All values come from RoadLens’s processed Georgia records in NHTSA FARS. The existing metrics API applies county, year, and roadway-class filters and keeps fatal-crash cases separate from fatalities. County and statewide context use the same filters.</p><p>2020–2023 are Final FARS. 2024 is the preliminary Annual Report File (ARF) and may be revised. FARS covers fatal crashes, not all crashes. Observed counts do not establish causation or measure roadway risk.</p></div>
          <div className="county-method-links"><a href="https://www.nhtsa.gov/crash-data-systems/fatality-analysis-reporting-system" target="_blank" rel="noreferrer">NHTSA FARS ↗</a><a href="https://www.nhtsa.gov/file-downloads?p=nhtsa%2Fdownloads%2FFARS%2F" target="_blank" rel="noreferrer">NHTSA annual archives ↗</a><Link href="/docs/FARS_VALIDATION.md">RoadLens validation report ↗</Link></div>
        </section>
        <footer className="page-footer"><span>ROADLENS · GEORGIA ROAD SAFETY INTELLIGENCE</span><span>NHTSA FARS · Georgia county records</span><Link href={dashboardHref}>Return to Dashboard ↑</Link></footer>
      </main>
    </div>
  );
}
