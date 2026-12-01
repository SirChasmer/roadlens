# RoadLens

RoadLens is a Georgia road-safety intelligence dashboard built on official NHTSA FARS crash records. The first version is limited to **fatal crashes** in Georgia from 2020–2024. It distinguishes fatal crash counts (cases) from fatalities (people killed), labels 2024 as preliminary ARF data, and does not calculate crash rates.

## Run the app

Requirements: Node.js 20.9+ and pnpm 10+.

```sh
pnpm install
pnpm dev
```

Open the local URL printed by Next.js. For a production check:

```sh
pnpm build
pnpm start
```

## Data and processing

Processed application data is in `data/processed/fars/`. The dashboard fetches filtered summaries from a Next.js route; the full crash-level file stays on the server and is not sent to the browser. County polygons come from the U.S. Census Bureau's 2025 1:500,000 cartographic boundary file, subset to Georgia and served as a compact GeoJSON layer.

Regenerate FARS outputs from the official archives:

```sh
python3 scripts/process_fars.py
```

Regenerate Georgia county polygons from the downloaded Census ZIP:

```sh
python3 scripts/prepare_county_geometry.py
```

Source links, data vintage, processing rules, field definitions, coordinate screening, county FIPS validation, and aggregate checks are documented in `DATA_SOURCES.md`, `docs/FARS_VALIDATION.md`, `docs/FARS_DATA_DICTIONARY.md`, and `data/raw/*/source-manifest.json`.

## Important scope notes

- FARS records qualifying fatal motor-vehicle crashes; it does not represent all police-reported crashes or nonfatal injuries.
- 2020–2023 are Final FARS. 2024 is the Annual Report File (ARF), preliminary and subject to revision.
- County and functional-class comparisons are raw counts, not roadway risk measures. No crash rates are calculated.
- One 2023 coordinate pair is outside valid coordinate bounds. Its crash remains counted, but it is not mapped.
