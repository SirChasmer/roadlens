"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CountyFeature } from "@/lib/data";
import type { ExplorerData } from "@/lib/explorer-data";
import { joinCountyGeometry, type ExplorerMapCollection } from "@/lib/explorer-geo";

const Georgia3DMap = dynamic(() => import("@/components/Georgia3DMap"), {
  ssr: false,
  loading: () => <div className="explorer-map-loading" role="status">Preparing the county model…</div>,
});

const formatNumber = (value: number) => new Intl.NumberFormat("en-US").format(value);
const yearOptions = [2020, 2021, 2022, 2023, 2024];

function PanelTitle({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return <div className="section-title explorer-section-title"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><p>{detail}</p></div>;
}

export default function ThreeDExplorer() {
  const [data, setData] = useState<ExplorerData | null>(null);
  const [geometry, setGeometry] = useState<CountyFeature[]>([]);
  const [year, setYear] = useState(2020);
  const [selectedCounty, setSelectedCounty] = useState<string | null>(null);
  const [compareCounty, setCompareCounty] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [renderedCount, setRenderedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [statsResponse, geometryResponse] = await Promise.all([
          fetch("/api/3d-explorer", { signal: controller.signal, cache: "force-cache" }),
          fetch("/geo/georgia-counties.geojson", { signal: controller.signal, cache: "force-cache" }),
        ]);
        if (!statsResponse.ok || !geometryResponse.ok) {
          throw new Error("Explorer data or Georgia county boundaries could not be loaded.");
        }
        const [stats, featureCollection] = await Promise.all([
          statsResponse.json() as Promise<ExplorerData>,
          geometryResponse.json() as Promise<{ features: CountyFeature[] }>,
        ]);
        if (stats.county_count !== 159 || featureCollection.features.length !== 159) {
          throw new Error(`Expected 159 county records and boundaries; received ${stats.county_count} and ${featureCollection.features.length}.`);
        }
        setData(stats);
        setGeometry(featureCollection.features);
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Explorer data could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => {
      setReducedMotion(query.matches);
      if (query.matches) setIsPlaying(false);
    };
    updatePreference();
    query.addEventListener("change", updatePreference);
    return () => query.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (!isPlaying || reducedMotion) return;
    const interval = window.setInterval(() => {
      setYear((current) => yearOptions[(yearOptions.indexOf(current) + 1) % yearOptions.length]);
    }, 2800);
    return () => window.clearInterval(interval);
  }, [isPlaying, reducedMotion]);

  const joinedMapData = useMemo(() => {
    if (!data || geometry.length === 0) return null;
    try {
      return joinCountyGeometry(geometry, data.counties, year);
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : "County FIPS join failed." };
    }
  }, [data, geometry, year]);

  const selectedSummary = data?.counties.find((county) => county.county_fips === selectedCounty) ?? null;
  const compareSummary = data?.counties.find((county) => county.county_fips === compareCounty) ?? null;
  const selectedYear = data?.years.find((row) => row.year === year);
  const previousYear = data?.years.find((row) => row.year === year - 1);
  const yearChange = selectedYear && previousYear
    ? selectedYear.fatal_crashes - previousYear.fatal_crashes
    : null;

  const rankedCounties = useMemo(() => {
    if (!data) return [];
    return [...data.counties]
      .map((county) => ({ county, annual: county.years.find((row) => row.year === year)! }))
      .sort((a, b) => b.annual.fatal_crashes - a.annual.fatal_crashes || a.county.county_name.localeCompare(b.county.county_name));
  }, [data, year]);

  const periodChanges = useMemo(() => {
    if (!data) return [];
    return data.counties.map((county) => {
      const first = county.years.find((row) => row.year === 2020)?.fatal_crashes ?? 0;
      const last = county.years.find((row) => row.year === 2024)?.fatal_crashes ?? 0;
      return { county, first, last, change: last - first };
    });
  }, [data]);

  const largestIncrease = [...periodChanges].sort((a, b) => b.change - a.change)[0];
  const largestDecrease = [...periodChanges].sort((a, b) => a.change - b.change)[0];

  const comparisonTrend = useMemo(() => {
    if (!selectedSummary) return [];
    return selectedSummary.years.map((row) => ({
      year: row.year,
      selected: row.fatal_crashes,
      compared: compareSummary?.years.find((candidate) => candidate.year === row.year)?.fatal_crashes ?? null,
    }));
  }, [selectedSummary, compareSummary]);

  const selectPrimaryCounty = useCallback((fips: string) => {
    setSelectedCounty(fips);
    setCompareCounty((current) => current === fips ? null : current);
  }, []);

  const toggleCounty = useCallback((fips: string) => {
    if (selectedCounty === fips) {
      setSelectedCounty(null);
      return;
    }
    selectPrimaryCounty(fips);
  }, [selectedCounty, selectPrimaryCounty]);

  const handleCompareCounty = (value: string) => {
    const next = value || null;
    setCompareCounty(next === selectedCounty ? null : next);
  };

  const mapJoinError = joinedMapData && "error" in joinedMapData ? joinedMapData.error : "";
  const mapCollection: ExplorerMapCollection | null = joinedMapData && !("error" in joinedMapData)
    ? joinedMapData
    : null;
  const currentCountyCrashes = selectedSummary?.years.find((row) => row.year === year)?.fatal_crashes;
  const legendMaxCount = Math.max(1, data?.max_county_crashes ?? 1);
  const colorPosition = (count: number) => `${(count / legendMaxCount) * 100}%`;

  return (
    <div className="app-frame explorer-frame">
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
          <a className="nav-link active" href="/3d-explorer" aria-current="page"><span className="nav-glyph" aria-hidden="true">◉</span>3D Explorer</a>
          <a className="nav-link" href="/#roadway-analysis"><span className="nav-glyph" aria-hidden="true">≋</span>Roadway analysis</a>
          <a className="nav-link" href="/#methodology"><span className="nav-glyph" aria-hidden="true">ⓘ</span>Methodology & sources</a>
          <a className="nav-link" href="/ai-overview"><span className="nav-glyph" aria-hidden="true">✳</span>AI Overview</a>
        </nav>
        <div className="mobile-ai-links">
          <a className="mobile-explorer-link" href="/3d-explorer" aria-current="page"><span aria-hidden="true">◉</span>3D Explorer</a>
          <a className="mobile-explorer-link mobile-ai-link" href="/ai-overview"><span aria-hidden="true">✳</span>AI Overview</a>
        </div>
        <div className="sidebar-bottom">
          <div className="source-badge"><span className="status-dot" /><div><strong>Verified source</strong><span>NHTSA FARS · 2020–2024</span></div></div>
          <p>Fatal crash records only.<br />Counts are not risk-adjusted rates.</p>
        </div>
      </aside>

      <main className="main-content explorer-main">
        <header className="topbar">
          <div className="breadcrumb"><span>GEORGIA</span><b>/</b><strong>3D COUNTY EXPLORER</strong></div>
          <div className="topbar-meta"><span className="live-dot" /> FARS FATAL CRASHES <i /> 2020–2024</div>
        </header>

        <section className="hero-block explorer-hero">
          <div className="hero-copy">
            <div className="hero-overline"><span>SPATIAL ANALYSIS</span><span className="hero-line" /></div>
            <h1>Explore Georgia<br /><em>county by county.</em></h1>
            <p>Turn observed fatal-crash counts into a 3D county view. Select a year, inspect a county, and compare its history.</p>
          </div>
          <div className="hero-aside">
            <div className="scope-tag"><span className="scope-icon">3D</span><span><b>159 counties</b><small>Local county boundaries · no map key</small></span></div>
            <div className="prelim-note"><span className="note-bar" /><div><b>2024 is preliminary</b><small>Annual Report File (ARF); subject to revision.</small></div></div>
          </div>
        </section>

        <section className="explorer-controls" aria-label="3D Explorer controls">
          <div className="explorer-year-control">
            <label htmlFor="explorer-year">DISPLAY YEAR</label>
            <select id="explorer-year" value={year} onChange={(event) => { setYear(Number(event.target.value)); setIsPlaying(false); }} disabled={loading || Boolean(error)}>
              {yearOptions.map((option) => <option key={option} value={option}>{option}{option === 2024 ? " · preliminary ARF" : " · final FARS"}</option>)}
            </select>
          </div>
          <div className="explorer-play-group">
            <button className="explorer-play-button" type="button" onClick={() => setIsPlaying((playing) => !playing)} disabled={loading || Boolean(error) || reducedMotion} aria-pressed={isPlaying}>
              <span aria-hidden="true">{isPlaying ? "Ⅱ" : "▶"}</span>{isPlaying ? "Pause" : "Play years"}
            </button>
            <span className="play-hint" role="status">{reducedMotion ? "Animation paused by your reduced-motion preference." : "Cycles through each year every 2.8 seconds."}</span>
          </div>
          <div className="selected-year-badge"><span>{year === 2024 ? "PRELIMINARY" : "FINAL FARS"}</span><b>{year}</b></div>
        </section>

        {year === 2024 && <div className="inline-vintage explorer-vintage"><span>PRELIMINARY DATA</span> 2024 uses NHTSA’s Annual Report File (ARF), not final FARS.</div>}
        {error && <div className="error-banner" role="alert">{error} <button type="button" onClick={() => window.location.reload()}>Retry</button></div>}
        {mapJoinError && <div className="error-banner" role="alert">{mapJoinError}</div>}

        <section className="metrics-grid explorer-metrics" aria-label={`${year} statewide counts`} aria-busy={loading}>
          <article className="metric-card metric-primary"><div className="metric-card-top"><span>STATEWIDE FATAL CRASHES</span><span className="metric-icon metric-icon-crash" aria-hidden="true">↗</span></div><strong>{selectedYear ? formatNumber(selectedYear.fatal_crashes) : "—"}</strong><p>Unique fatal crash cases · {year}</p><span className="metric-foot">CASE COUNT <b>↗</b></span></article>
          <article className="metric-card"><div className="metric-card-top"><span>FATALITIES</span><span className="metric-icon metric-icon-fatality" aria-hidden="true">✳</span></div><strong>{selectedYear ? formatNumber(selectedYear.fatalities) : "—"}</strong><p>People killed in those crashes</p><span className="metric-foot">PERSON COUNT <b>↗</b></span></article>
          <article className="metric-card"><div className="metric-card-top"><span>COUNTIES IN MODEL</span><span className="metric-icon metric-icon-county" aria-hidden="true">⌖</span></div><strong>{data ? data.county_count : "—"}<small className="metric-denom">/ 159</small></strong><p>{renderedCount ? `${renderedCount} counties currently visible` : "County geometry and FIPS joined"}</p><span className="metric-foot">CENSUS GEOID JOIN <b>↗</b></span></article>
          <article className="metric-card"><div className="metric-card-top"><span>YEAR-OVER-YEAR CHANGE</span><span className="metric-icon metric-icon-location" aria-hidden="true">↕</span></div><strong>{yearChange === null ? "—" : `${yearChange > 0 ? "+" : ""}${formatNumber(yearChange)}`}</strong><p>{previousYear ? `${year - 1} to ${year} fatal-crash cases` : "No prior year in this view"}</p><span className="metric-foot">COUNT DIFFERENCE <b>↗</b></span></article>
        </section>

        <section className="explorer-workspace">
          <article className="panel explorer-map-panel">
            <div className="explorer-map-heading">
              <PanelTitle eyebrow="GEORGIA · 159 COUNTIES" title="Fatal-crash count by county" detail={`Extruded for ${year}`} />
              <span className="map-data-status"><i />{renderedCount ? `${renderedCount} counties rendered` : "Loading county geometry"}</span>
            </div>
            <p className="explorer-map-description">Height and color both encode observed fatal-crash cases. Taller and darker polygons mean more recorded fatal crashes in the selected year.</p>
            <div className="explorer-map-viewport" aria-busy={loading || !mapCollection}>
              {loading && <div className="explorer-map-loading" role="status">Loading the FARS summaries and county boundaries…</div>}
              {!loading && mapCollection && <Georgia3DMap
                collection={mapCollection}
                maxCountyCrashes={data?.max_county_crashes ?? 1}
                selectedCounty={selectedCounty}
                onSelectCounty={toggleCounty}
                onRenderedCount={setRenderedCount}
                onMapError={setMapError}
              />}
              {!loading && mapError && <div className="map-error-note" role="alert">{mapError}</div>}
            </div>
            <div className="extrusion-legend" aria-label="Map height and color legend">
              <div><b>COUNT SCALE</b><span>Linear height: 90 visual meters per fatal crash; intentionally exaggerated.</span></div>
              <div className="extrusion-gradient" aria-hidden="true" style={{ background: `linear-gradient(90deg, #d4e4e1 0%, #a7c9c3 ${colorPosition(Math.min(5, legendMaxCount))}, #70aaa2 ${colorPosition(Math.min(15, legendMaxCount))}, #3e817d ${colorPosition(Math.min(35, legendMaxCount))}, #174e55 100%)` }} />
              <div className="extrusion-ticks"><span>0</span><span>{formatNumber(Math.min(5, legendMaxCount))}</span><span>{formatNumber(Math.min(15, legendMaxCount))}</span><span>{formatNumber(Math.min(35, legendMaxCount))}</span><span>{formatNumber(legendMaxCount)}</span></div>
              <div className="extrusion-legend-units"><span>FEWER CASES</span><span>MORE CASES</span></div>
            </div>
            <p className="explorer-risk-note"><strong>Counts are not risk.</strong> These are observed FARS fatal-crash cases, not rates, probabilities, or a measure of county road safety. No traffic-exposure denominator is included.</p>
            <p className="explorer-map-error-inline" aria-live="polite">{mapError}</p>
          </article>

          <aside className="panel county-investigation" aria-label="County investigation">
            <PanelTitle eyebrow={selectedSummary ? "COUNTY INVESTIGATION" : "STATEWIDE OVERVIEW"} title={selectedSummary?.county_name ?? "Georgia"} detail={selectedSummary ? `FIPS ${selectedSummary.county_fips}` : `${year} observed counts${year === 2024 ? " · preliminary ARF" : " · final FARS"}`} />
            {selectedSummary ? <>
              <div className="selected-county-metrics">
                <div><span>FATAL CRASHES · {year}</span><strong>{formatNumber(currentCountyCrashes ?? 0)}</strong></div>
                <div><span>FATALITIES · {year}</span><strong>{formatNumber(selectedSummary.years.find((row) => row.year === year)?.fatalities ?? 0)}</strong></div>
                <div><span>SHARE OF STATEWIDE CASES</span><strong>{((selectedSummary.years.find((row) => row.year === year)?.statewide_crash_share ?? 0) * 100).toFixed(2)}%</strong></div>
              </div>
              <div className="county-picker-control">
                <label htmlFor="primary-county">Selected county</label>
                <select id="primary-county" value={selectedCounty ?? ""} onChange={(event) => event.target.value && selectPrimaryCounty(event.target.value)}>
                  {data?.counties.map((county) => <option key={county.county_fips} value={county.county_fips}>{county.county_name}</option>)}
                </select>
              </div>
              <div className="county-picker-control compare-picker-control">
                <label htmlFor="compare-county">Compare with another county</label>
                <select id="compare-county" value={compareCounty ?? ""} onChange={(event) => handleCompareCounty(event.target.value)}>
                  <option value="">No comparison county</option>
                  {data?.counties.filter((county) => county.county_fips !== selectedCounty).map((county) => <option key={county.county_fips} value={county.county_fips}>{county.county_name}</option>)}
                </select>
              </div>
              {compareSummary && <div className="selected-compare-counts"><span>{compareSummary.county_name} · {year}</span><b>{formatNumber(compareSummary.years.find((row) => row.year === year)?.fatal_crashes ?? 0)} fatal crashes</b><small>{formatNumber(compareSummary.years.find((row) => row.year === year)?.fatalities ?? 0)} fatalities</small></div>}
              <div className="investigation-trend-heading"><span>FIVE-YEAR TREND</span><small>Fatal crashes · cases</small></div>
              <div className="investigation-chart" role="img" aria-label={`${selectedSummary.county_name}${compareSummary ? ` compared with ${compareSummary.county_name}` : ""} fatal-crash counts from 2020 to 2024`}>
                <ResponsiveContainer width="100%" height="100%"><LineChart data={comparisonTrend} margin={{ top: 7, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e7ecee" strokeDasharray="3 5" />
                  <XAxis dataKey="year" tickLine={false} axisLine={false} tick={{ fill: "#728187", fontSize: 10 }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#89969a", fontSize: 9 }} />
                  <Tooltip formatter={(value, name) => [formatNumber(Number(value)), name === "selected" ? selectedSummary.county_name : compareSummary?.county_name ?? "Comparison"]} contentStyle={{ border: "1px solid #e1e8e9", borderRadius: 8, fontSize: 11 }} />
                  <ReferenceLine x={year} stroke="#d18b4d" strokeDasharray="4 4" />
                  <Line isAnimationActive={!reducedMotion} type="monotone" dataKey="selected" name="selected" stroke="#28696a" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
                  {compareSummary && <Line isAnimationActive={!reducedMotion} type="monotone" dataKey="compared" name="compared" stroke="#d59a5e" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />}
                </LineChart></ResponsiveContainer>
              </div>
              <div className="trend-legend"><span><i className="trend-swatch selected" />{selectedSummary.county_name}</span>{compareSummary && <span><i className="trend-swatch compared" />{compareSummary.county_name}</span>}</div>
              <details className="explorer-data-table county-history-table">
                <summary>View exact yearly values</summary>
                <div className="explorer-table-wrap"><table><caption>Observed FARS counts by year</caption><thead><tr><th scope="col">Year</th><th scope="col">Fatal crashes</th><th scope="col">Fatalities</th></tr></thead><tbody>{selectedSummary.years.map((row) => <tr key={row.year}><th scope="row">{row.year}{row.year === 2024 ? "*" : ""}</th><td>{formatNumber(row.fatal_crashes)}</td><td>{formatNumber(row.fatalities)}</td></tr>)}</tbody></table><p>* 2024 is preliminary Annual Report File data.</p></div>
              </details>
            </> : <div className="statewide-overview">
              <div className="statewide-overview-metrics">
                <div><span>FATAL CRASHES · {year}</span><strong>{selectedYear ? formatNumber(selectedYear.fatal_crashes) : "—"}</strong><small>Unique fatal crash cases</small></div>
                <div><span>FATALITIES · {year}</span><strong>{selectedYear ? formatNumber(selectedYear.fatalities) : "—"}</strong><small>People killed in those crashes</small></div>
              </div>
              <div className="statewide-rank-heading"><span>FIVE HIGHEST OBSERVED COUNTS</span><small>Fatal crashes · cases</small></div>
              <ol className="statewide-rank-list">{rankedCounties.slice(0, 5).map(({ county, annual }, index) => <li key={county.county_fips}>
                <span className="statewide-rank-number">{String(index + 1).padStart(2, "0")}</span>
                <span className="statewide-rank-name">{county.county_name}</span>
                <span className="statewide-rank-value">{formatNumber(annual.fatal_crashes)}</span>
                <span className="statewide-rank-track"><i style={{ width: `${rankedCounties[0]?.annual.fatal_crashes ? (annual.fatal_crashes / rankedCounties[0].annual.fatal_crashes) * 100 : 0}%` }} /></span>
              </li>)}</ol>
              <div className="statewide-yoy-note"><b>{yearChange === null ? "Year-over-year observation" : `${year - 1} → ${year} · ${yearChange > 0 ? "+" : ""}${formatNumber(yearChange)} fatal crashes`}</b><span>{yearChange === null ? "No prior year is available in this series." : `Statewide recorded fatal-crash cases ${yearChange > 0 ? "increased" : yearChange < 0 ? "decreased" : "were unchanged"} by ${formatNumber(Math.abs(yearChange))}. Count difference only; not a change in risk.${year === 2024 ? " The current year is preliminary ARF data." : ""}`}</span></div>
              <div className="county-quick-select-control"><label htmlFor="county-quick-select">INVESTIGATE A COUNTY</label><select id="county-quick-select" value="" onChange={(event) => event.target.value && selectPrimaryCounty(event.target.value)} disabled={!data}><option value="">Select a Georgia county</option>{data?.counties.map((county) => <option key={county.county_fips} value={county.county_fips}>{county.county_name}</option>)}</select></div>
              <p className="statewide-count-caveat">These are observed fatal-crash counts, not county safety rankings or exposure-adjusted rates.</p>
            </div>}
          </aside>
        </section>

        <section className="explore-data-section">
          <div className="explore-data-header"><div><span className="eyebrow">OBSERVED PATTERNS</span><h2>Explore the data</h2><p>Descriptive comparisons of FARS fatal-crash counts. They do not explain why the counts differ.</p></div><span className="counts-only-badge">COUNTS ONLY · NO EXPOSURE RATE</span></div>
          {loading ? <div className="panel explorer-insight-loading" role="status">Loading annual county summaries…</div> : data && <div className="insight-grid">
            <article className="panel insight-card">
              <span className="eyebrow">HIGHEST OBSERVED · {year}</span>
              <h3>{rankedCounties[0]?.county.county_name ?? "—"}</h3>
              <strong>{formatNumber(rankedCounties[0]?.annual.fatal_crashes ?? 0)} <small>fatal crashes</small></strong>
              <p>Largest county count in the selected year. Raw count only.</p>
            </article>
            <article className="panel insight-card">
              <span className="eyebrow">STATEWIDE CHANGE</span>
              <h3>{yearChange === null ? "First year shown" : `${yearChange > 0 ? "+" : ""}${formatNumber(yearChange)} cases`}</h3>
              <strong>{yearChange === null ? "—" : `${year - 1} → ${year}`}</strong>
              <p>{year === 2024 ? "The ending year is preliminary ARF data." : yearChange === null ? "No earlier year is available in this series." : "Difference in observed annual fatal-crash counts."}</p>
            </article>
            <article className="panel insight-card">
              <span className="eyebrow">LARGEST COUNTY INCREASE · 2020–24</span>
              <h3>{largestIncrease?.county.county_name ?? "—"}</h3>
              <strong>+{formatNumber(largestIncrease?.change ?? 0)} <small>cases</small></strong>
              <p>2020 Final FARS to 2024 preliminary ARF; count difference only.</p>
            </article>
            <article className="panel insight-card">
              <span className="eyebrow">LARGEST COUNTY DECREASE · 2020–24</span>
              <h3>{largestDecrease?.county.county_name ?? "—"}</h3>
              <strong>{formatNumber(largestDecrease?.change ?? 0)} <small>cases</small></strong>
              <p>2020 Final FARS to 2024 preliminary ARF; count difference only.</p>
            </article>
          </div>}
        </section>

        <section className="panel all-counties-panel">
          <div className="explore-data-header county-table-heading"><div><span className="eyebrow">ACCESSIBLE MAP ALTERNATIVE</span><h2>County values</h2><p>All 159 Georgia counties · selected year {year} · fatal-crash cases and fatalities.</p></div></div>
          <div className="explorer-table-wrap all-county-table-wrap">
            <table><caption>FARS observed counts by Georgia county for {year}</caption><thead><tr><th scope="col">County</th><th scope="col">County FIPS</th><th scope="col">Fatal crashes</th><th scope="col">Fatalities</th><th scope="col">Statewide crash share</th><th scope="col">Select</th></tr></thead><tbody>
              {data?.counties.map((county) => {
                const annual = county.years.find((row) => row.year === year);
                return <tr key={county.county_fips} className={selectedCounty === county.county_fips ? "selected-table-row" : ""}>
                  <th scope="row">{county.county_name}</th><td>{county.county_fips}</td><td>{formatNumber(annual?.fatal_crashes ?? 0)}</td><td>{formatNumber(annual?.fatalities ?? 0)}</td><td>{((annual?.statewide_crash_share ?? 0) * 100).toFixed(2)}%</td>
                  <td><button type="button" className="table-select-button" onClick={() => selectPrimaryCounty(county.county_fips)} aria-label={`Select ${county.county_name} County`}>{selectedCounty === county.county_fips ? "Selected" : "Inspect"}</button></td>
                </tr>;
              })}
            </tbody></table>
          </div>
        </section>

        <section className="explorer-method panel">
          <div><span className="eyebrow">METHOD & SOURCES</span><h2>What the 3D view means</h2><p>One FARS accident record is one fatal crash; the FATALS field is the number of people killed. County and annual views use the existing processed FARS aggregates, joined to 2025 Census county boundaries by five-digit GEOID/FIPS.</p><p>County height is a linear, deliberately exaggerated visual scale of fatal-crash counts (90 visual meters per case); it does not represent real terrain height. Color uses a fixed count scale across years. Neither measure is a rate, risk, probability, or evidence that one county is safer or more dangerous. Traffic exposure is not part of this dataset.</p><p>2020–2023 are Final FARS. 2024 is the preliminary Annual Report File (ARF), which may be revised. Missing county/year aggregate rows represent zero observed FARS fatal-crash cases in this case-level census; they are not treated as suppressed data.</p></div>
          <div className="explorer-source-links"><a href="https://www.nhtsa.gov/crash-data-systems/fatality-analysis-reporting-system" target="_blank" rel="noreferrer">NHTSA FARS ↗</a><a href="https://www.nhtsa.gov/resources-guide/glossary-highway-safety-terms-and-definitions" target="_blank" rel="noreferrer">NHTSA ARF definition ↗</a><a href="https://www2.census.gov/geo/tiger/GENZ2025/shp/" target="_blank" rel="noreferrer">Census 2025 boundaries ↗</a><a href="/docs/FARS_VALIDATION.md">Validation report ↗</a></div>
        </section>
        <footer className="explorer-footer"><span>ROADLENS · GEORGIA ROAD SAFETY INTELLIGENCE</span><span>Source data retrieved November 30, 2026</span><a href="/">Return to overview ↗</a></footer>
      </main>
    </div>
  );
}
