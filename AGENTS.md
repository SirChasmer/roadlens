# RoadLens project instructions

## Project goal

Build RoadLens, a clear and reliable Georgia road safety data application for the GaSTC Web and Mobile Applications competition on December 5, 2026. Prioritize a working, explainable product over extra scope. The developer is working individually and needs implementation choices to remain understandable.

## Current project state

The repository started as a blank project containing only `README.md` and `LICENSE`. Confirm the current tree and preserve any work that appears later before making broad changes.

## Product and data rules

- Never invent, estimate, or label sample values as real. Clearly label any fixture/demo data and keep it separate from production datasets.
- Every displayed metric must have a traceable source, date range, definition, and transformation. Include dataset version/download date when available.
- Do not calculate a crash rate unless crash counts and traffic exposure can be joined at a compatible geography, road segment, and time period, with documented units and assumptions. County AADT summaries are not countywide vehicle-miles traveled.
- Keep observed counts, rates, modeled values, and missing values visibly distinct. Do not treat missing data as zero.
- Document reporting coverage, suppression, revisions, geocoding/matching uncertainty, and any filtering in the methodology view.
- Prefer official GDOT, NHTSA, and U.S. Census sources. Link attribution close to the data and in a dedicated methodology/sources page.
- Do not fetch sensitive person-level crash report details. Use public aggregate/open data only.

## Technical direction

- Preferred application stack: Next.js, React, TypeScript, Tailwind CSS, Recharts, and Leaflet with a React Leaflet adapter.
- Use TypeScript strict mode. Keep visual components separate from data loading, normalization, and metric calculations.
- Use a small, typed, normalized data layer. Keep source files and generated/curated application datasets distinguishable; document how to regenerate curated data.
- Put source adapters and metric logic in server-side or build-time modules where practical. Avoid sending large raw datasets to the browser.
- Use GeoJSON with a stable county identifier (county FIPS) for choropleths. Simplify geometry for browser delivery while retaining a documented source and simplification process.
- Make map and chart views usable on keyboard and touch devices; provide a tabular or textual equivalent for key map findings.
- Avoid adding dependencies unless they solve a clear need. Keep the project easy to run and deploy with documented commands and environment requirements.
- Do not claim a feature works until it has been exercised in the app. Do not add/run tests unless the user asks for verification; when asked, report exactly what was run and its result.

## Design and implementation priorities

- Aim for a professional transportation analytics interface: strong hierarchy, restrained color, legible type, consistent spacing, and responsive layouts.
- Prioritize meaningful dashboard context, county exploration, year/county filters supported by the actual data, and a concise methodology page.
- Use accessible color contrast, explicit units, descriptive empty/loading/error states, and visible data freshness.
- Prefer a small number of useful interactions over animation or decoration.
- Keep the MVP narrow enough to finish and explain by the competition deadline. Establish data availability before promising county/year/road-type filters.

## Suggested repository organization

Adapt to any framework already present rather than replacing it without reason. If starting fresh with Next.js App Router:

```text
src/
  app/                  # routes, layout, page entry points
  components/           # reusable interface, charts, map, filters
  features/             # dashboard, county explorer, methodology UI
  lib/
    data/               # source adapters, schemas, curated-data access
    metrics/            # documented calculations
    geo/                # county keys, geometry helpers
  types/                # shared domain types
data/
  sources/              # source manifests and small provenance notes; avoid committing huge raw files
  curated/              # compact, reproducible app-ready data
scripts/                # data processing and geometry simplification
public/geo/              # browser-ready county geometry
```

## Data-source starting points and caveats

- GDOT Crash Reporting page and public Crash Data Dashboard: https://www.dot.ga.gov/GDOT/pages/CrashReporting.aspx . GDOT describes the dashboard as public-road crash and vehicle data with county/region filters, covering the most recent five years. Confirm export/download and historical coverage before designing the app data contract.
- GDOT Road & Traffic Data / TADA downloads: https://www.dot.ga.gov/GDOT/Pages/RoadTrafficData.aspx . GDOT publishes traffic counts and road inventory downloads; inspect product metadata and file schemas before joining. TADA counts are observations at sites/segments and are not automatically complete exposure for every county road.
- GDOT Traffic Monitoring Program guide (describes AADT products, counts, GIS and annual traffic data): https://www.dot.ga.gov/DriveSmart/Data/Documents/Guides/2025_Georgia_Traffic_Monitoring_Program.pdf . Match crash and traffic years, roadway identifiers, direction/lane scope, and units before any rate calculation.
- NHTSA Fatality Analysis Reporting System (FARS): https://www.nhtsa.gov/research-data/fatality-analysis-reporting-system-fars . Consider as a well-documented public fallback or complementary fatal-crash dataset; it covers fatal crashes only and must not be presented as all crashes.
- U.S. Census TIGER/Line county boundaries: https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html . Join with county FIPS, not names; record boundary year and simplify geometry for web use.

## Data/geospatial risk checklist

1. Verify public crash-dashboard export/API access, available fields, update cadence, and exact years. If only dashboard aggregates are exportable, use those with their grain clearly documented; do not scrape a user-facing view as if it were a full incident file.
2. Treat geocoding and county assignment as uncertain near county borders. Prefer the official county field where provided; if spatially assigning points, document coordinate reference system and boundary rule.
3. Traffic counts are sampled stations or road segments, often with varying collection years. A nearest-site match can be misleading. Do not infer county exposure by averaging station AADT or multiplying by county road length without a defensible method.
4. Keep crash counts and traffic summaries as separate measures until road-segment/year matching is validated. If matched exposure cannot be supported before the deadline, ship counts/trends and explicitly defer rates.
5. GeoJSON size and rendering performance can become a problem. Use county polygons first, lazy-load Leaflet client-side, and keep interactive layers simple.

## Delivery workflow

- Before implementation, establish which public crash data can actually be exported and define a minimum viable data schema.
- Keep a source manifest with URL, publisher, retrieval date, coverage, fields, license/terms if stated, and transformation notes.
- For each feature, state the data grain and behavior in plain language so the developer can explain it to judges.
- Work in short milestones: data feasibility, runnable app shell, sourced overview, county map/filtering, methodology/accessibility, and final review/deployment.
- Update README with setup, data preparation, source attribution, and known limitations as the application grows.

## Git milestone workflow

- After each meaningful, reviewable development milestone, create a Git commit. Do not create commits for tiny or unrelated edits.
- Before committing, inspect `git status` and the full staged diff, then run the relevant checks for the milestone. Run the appropriate tests or a production build when applicable; report exactly what ran and whether it passed.
- Use clear, conventional commit messages that describe the change, such as `feat: add interactive Georgia county map`, `fix: correct county comparison ordering`, or `docs: update FARS methodology`.
- Never overwrite or rewrite existing history, force-push, or discard existing work. Do not stage unrelated changes as part of a milestone.
- Keep generated dependencies, build artifacts, secrets, and unnecessarily large raw source archives out of Git. Keep source manifests and the compact, reproducible application datasets under version control when useful to the project.
- Push completed milestone commits to the configured GitHub `origin/main` only after confirming the working tree, current branch, upstream, and remote are correct. If the branch is not `main`, the upstream is not `origin/main`, or local and remote history has diverged, stop and report the state before pushing.
- If authentication fails, a merge conflict occurs, or a push could overwrite someone else's work, stop and explain the issue. Do not attempt a risky workaround.
- After each milestone, report what changed, the commit hash, whether the commit was pushed successfully, and any remaining uncommitted changes.
