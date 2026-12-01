# RoadLens data-source assessment

**Checked:** November 30, 2026
**Purpose:** establish what can be obtained and joined before building the dashboard.

## Findings at a glance

| Source | Verified availability | Coverage and useful fields | RoadLens status |
|---|---|---|---|
| GDOT Crash Data Dashboard / Crash Query | GDOT says the public dashboard contains the most recent five years and supports county/region filtering. Numetric's Crash Query documentation says a query's raw table can be downloaded as CSV or XML. The public dashboard URL redirected during this check to an AASHTOWare/Numetric “page not found” page. | Georgia public-road crashes; dashboard has severity and crash-type filters, maps, and county/region filtering. The full GDOT-523 report schema includes crash date/time, county, location, latitude/longitude, and road of occurrence. Numetric Crash Query documents filter/search capabilities for date, severity, county, roadway functional class, route, etc. | **Potential primary source, but not implementation-ready until a working export is obtained and fields/coverage are inspected.** Export capability is verified for Crash Query generally, but current unauthenticated public-dashboard export access is unresolved. |
| GDOT Traffic / TADA products | The official GDOT download directory lists `Traffic_GeoDatabase.zip`, `Traffic_Tabular.zip`, `Traffic_Historical.zip`, and `2010_thr_2019_Published_Traffic.zip`. GDOT says TADA offers reports, graphs, and data export. Road inventory is available as a geodatabase and Excel archive. The official page says TADA data comes from the Georgia Traffic Monitoring Program. | Statewide public-road traffic monitoring; the Traffic Monitoring Program guide describes AADT from permanent/portable collection and WIM devices, with GIS, annual and historical products. The official road inventory includes functional classification and over 125,000 centerline miles. Exact fields, projection, annual ranges and identifiers inside the current ZIP files still need a schema check. | **Usable for a separate traffic layer/trend after inspection. Not yet approved as crash-rate exposure.** |
| NHTSA FARS | Official annual National CSV ZIPs for 2020–2024 downloaded and processed; the full archives and hashes are recorded in the manifest. | Nationwide fatal-crash census; Georgia crash-level fields include year/date, county, roadway functional class, coordinates, and fatalities. | **Usable and processed for the approved fatal-crash MVP.** Not a substitute for all reported crashes or nonfatal injury trends. |
| U.S. Census TIGER/Line | Official county boundary shapefiles are downloadable by year. | Georgia county polygons and stable county GEOIDs/FIPS. | **Usable for the county map**, joined by county FIPS; choose and document boundary vintage. |

## GDOT crash data: what is and is not established

### Verified

- GDOT describes the Crash Data Dashboard as crash and vehicle data on Georgia public roads, with map and filter views for city, county, or region, and says it includes the most recent five years. The dashboard is linked from [GDOT Crash Data & Reporting](https://www.dot.ga.gov/GDOT/pages/CrashReporting.aspx).
- Numetric's [Crash Query documentation](https://support.numetric.com/en/articles/3275998-crash-query-app-overview) says the query app can produce downloadable CSV and PDF reports. Its Raw Table can be customized by dataset and columns and downloaded as CSV or XML. The [GDOT report-generation guide](https://support.numetric.com/en/articles/3715579-gdot-how-to-generate-local-road-safety-plan-reports-in-numetric) describes downloading a query's raw table and using county-boundary filters. It instructs users to log in to `gdot.numetric.com`.
- The Numetric documentation describes separate crash, person, and vehicle tables. It describes date extent controls, severity-coded crash map points, county and functional-class roadway filters, and a configurable raw table. This supports the *existence of a query/export workflow*, not proof that every field is available to an anonymous dashboard visitor or that the export covers the full statewide history.
- The official [GDOT-523 crash form](https://www.dot.ga.gov/DriveSmart/Data/Documents/Crash%20Reports%20and%20Forms/DOT-523.pdf) and [crash reporting manual](https://crashmanual.dot.ga.gov/SectionContent/CrashLocation) define source-report fields including incident date/time, county, roadway of occurrence, latitude/longitude, and crash/vehicle/person details. GDOT says roadway coordinates are required on roadway crashes. That is the **report schema**, not confirmation that each item is included in a public dashboard export.
- GDOT county filter support means county comparisons are available in the dashboard experience. A recent secondary example reports downloading raw data for Fulton County for 2021–2025, but this is not an official download or an independent confirmation of the current public export path.

### Unresolved / must verify with a real export

- The public dashboard URL redirected to a page-not-found page in the browser on November 30, 2026. This might be a broken/old link or a temporary/vendor issue; it does not prove the dataset itself is unavailable.
- Whether the public dashboard now exposes “Raw Data” to an anonymous user, whether an account is required, or whether only the separate Crash Query tool permits export.
- The exact export formats available *from the public dashboard*, limits on row count, and whether exports are individual crashes or aggregates.
- The exact field names and completeness for crash date, county, KABCO/severity, coordinates, road functional class, route/road name, and crash ID. A report form containing a field does not prove that the export includes it.
- GDOT currently states “last 5 years”; exact start/end dates, treatment of incomplete current-year records, refresh cadence, and whether additional historical years are accessible through the more advanced tool need confirmation.

**Decision:** do not design a production data contract around the dashboard until a real CSV/XML export is downloaded, opened, and its metadata, row grain, years, and key columns are recorded. If access requires an account, use the existing public flow only; request account/access help through GDOT/Numetric if needed rather than scraping a visual dashboard.

## GDOT traffic products

- Official entry point: [GDOT Road & Traffic Data](https://www.dot.ga.gov/GDOT/Pages/RoadTrafficData.aspx).
- Official downloads directory: [GDOT OTD Road and Traffic Data files](https://myfiles.dot.ga.gov/OTD/RoadAndTrafficData/). On the date checked it listed `Traffic_GeoDatabase.zip` (~15 MB), `Traffic_Tabular.zip` (~5.8 MB), `Traffic_Historical.zip` (~594 MB), and a 2010–2019 published-traffic archive (~516 MB); road inventory Excel and geodatabase archives were also listed. File sizes and latest dates are from the listing and can change.
- GDOT's [Georgia Traffic Monitoring Program guide](https://www.dot.ga.gov/DriveSmart/Data/Documents/Guides/2025_Georgia_Traffic_Monitoring_Program.pdf) explains that AADT is collected at permanent/portable count locations and WIM devices and that GIS, annual, and historical products are offered. The data are observations/estimates tied to count sites or roadway segments, not a complete traffic census of all local roads.
- GDOT says [Road Inventory downloads](https://www.dot.ga.gov/GDOT/Pages/RoadTrafficData.aspx) are available as spatial geodatabase and tabular Excel and include state routes, county roads and city streets. The page describes functional classification and other roadway attributes in its inventory application.
- The download directory confirms actual archives exist, but the page itself does not expose their internal schema. Before use, inspect archive contents and metadata for format (for example, file geodatabase, spreadsheet or CSV), coordinate reference system, year, count type, AADT unit, road/segment identifiers, direction/lane scope, and update date.

## FARS fatal-crash dataset (acquired and processed)

The approved MVP data is the official NHTSA FARS annual National CSV package for each year 2020–2024. The five original ZIP files are stored under `data/raw/fars/`; exact direct URLs, byte sizes, SHA-256 hashes, retrieval date, and ZIP integrity results are recorded in [`data/raw/fars/source-manifest.json`](data/raw/fars/source-manifest.json). Only each archive's `accident.csv` was read. Person and vehicle tables were not extracted.

- Official download directory: [NHTSA FARS file downloads](https://www.nhtsa.gov/file-downloads?p=nhtsa%2Fdownloads%2FFARS%2F).
- Annual ZIP pattern: `https://static.nhtsa.gov/nhtsa/downloads/FARS/{year}/National/FARS{year}NationalCSV.zip`.
- FARS definition: [NHTSA FARS overview](https://www.nhtsa.gov/crash-data-systems/fatality-analysis-reporting-system). FARS cases are fatal motor-vehicle crashes on public trafficways, where a death occurs within 30 days.
- Field definitions: [FARS Analytical User's Manual (through 2024)](https://rosap.ntl.bts.gov/view/dot/89797) and [2024 FARS/CRSS Coding and Validation Manual](https://rosap.ntl.bts.gov/view/dot/89795).
- Format and coverage verified locally: national CSV files inside annual ZIP packages, all 50 states/DC/Puerto Rico, one row per fatal crash in `accident.csv`. Data years included here: 2020, 2021, 2022, 2023, and 2024. 2024 is the Annual Report File (ARF)/preliminary vintage in NHTSA's 2024 annual summary; earlier years in that summary are final.
- Selected source fields: `STATE`, `ST_CASE`, `YEAR`, `MONTH`, `DAY`, `COUNTY`, `COUNTYNAME`, `LATITUDE`, `LONGITUD`, `FUNC_SYS`, `FATALS`. `STATENAME` is used as a consistency check. Definitions and transformed field names are in [`docs/FARS_DATA_DICTIONARY.md`](docs/FARS_DATA_DICTIONARY.md).
- Processing command: `python3 scripts/process_fars.py`. It uses only Python's standard library; validates all ZIP members, reads the crash table as Windows-1252 (including BOM cleanup), filters `STATE=13`, keys records by year and `ST_CASE`, validates date/count fields, keeps valid county records with five-character FIPS, and nulls invalid coordinates without dropping the crash. Processing rules and results are in [`docs/FARS_VALIDATION.md`](docs/FARS_VALIDATION.md).
- Application-ready outputs are in `data/processed/fars/`: crash-level `crashes.json` (~2.16 MB); county totals `counties.json`; county-by-year `county-year.json`; annual totals `yearly.json`; annual functional-class totals `functional-class.json`; and machine-readable `validation.json`. Fatal crash counts (row counts) and fatalities (`FATALS` sums) are separate measures.
- Validation outcome: all five years processed; 7,673 unique Georgia fatal crashes and 8,276 fatalities; 159 county FIPS identifiers; zero missing county identifiers; one invalid coordinate pair in 2023; zero missing raw coordinate pairs; zero duplicate case IDs and zero Georgia crash records excluded for invalid keys, dates, or fatality counts. The single invalid coordinate pair remains in crash/count aggregates with null map coordinates.
- Published-total cross-check: 2020–2022 fatality totals match Georgia's NHTSA FY2025 Annual Report (1,658; 1,809; 1,796). The 2023 final FARS total of 1,610 matches NHTSA's later 2024 overview table; Georgia's FY2025 Annual Report lists 1,615 under “2023 FARS [FY24]”, so that older table differs by five. The 2024 archive total of 1,403 matches the 2024 Annual Report File total in NHTSA's 2024 overview. This vintage discrepancy is documented; raw counts were not adjusted.
- Limitation: FARS only covers fatal crashes, so do not label these as all crashes or use them to describe nonfatal injury crashes. 2024 is preliminary/ARF and may be revised. Coordinate validity uses numeric ranges and GDOT's published Georgia geographic bounds; no point-level geocoding was attempted. Functional class is a broad road category, not a route/segment ID. No crash rates are calculated.

## Can crashes and traffic be joined?

**County join:** county and year aggregation is technically possible for crash counts and traffic summaries if both products contain compatible county and year. This produces side-by-side county indicators, not automatically a valid crash rate.

**Segment join:** a defensible segment-level rate would need crash coordinates or stable route/segment identifiers, matched to the corresponding GDOT roadway segment; compatible direction, segment length, traffic count year, and AADT definition; and a defined exposure calculation (for example, AADT × segment length × days). A nearest traffic-count point to a crash point is not a reliable segment join by itself.

**Finding:** current sources show that both datasets exist and are downloadable in some form, but no reviewed documentation proves a ready-made row-level crash-to-traffic key or exposure dataset that can be merged without data preparation and validation. For the December 5 build, keep traffic counts as a separate contextual layer or panel. Do not publish crash rates until a segment/year match and units are validated.

## Smallest defensible implementation dataset

Start with a **Georgia-only, crash-level FARS extract for 2020–2024** containing only:

- crash year and date;
- county FIPS/code;
- latitude/longitude where valid;
- roadway functional class;
- fatality count / crash case key needed to count cases once.

This is compact, official, available in documented annual CSV files, and enough for an honest county map, yearly fatal-crash trend, and road-class comparisons. Label every view “fatal crashes (FARS)” and show data year/update date. Use Census county boundaries. Do not infer a rate from it.

In parallel, download and inspect the GDOT dashboard's current public export. If it is available and its required fields/years are present, it can become the main crash dataset for all reported public-road crashes; use a separate source adapter and record the exact retrieved file. Add only the small GDOT traffic tabular/geodatabase product needed for a separate traffic context view after checking its schema. Do not start with the 594 MB historical archive unless the smaller current products lack the needed years.

## Exact files/answers to obtain before application data code

1. A current GDOT Crash Data Dashboard raw CSV/XML export (or a screenshot/export dialog showing that the data export is unavailable). Record retrieval date, filter parameters, row count, years, grain, and fields. Specifically confirm `crash date`, `county`, `severity`, `latitude`, `longitude`, `functional class/road class`, and whether road type is a crash-level field or only a filter.
2. **Completed:** 2020–2024 National FARS CSV ZIPs from NHTSA, Georgia-only crash-level extract, and applicable NHTSA manuals; see [`docs/FARS_VALIDATION.md`](docs/FARS_VALIDATION.md) and [`docs/FARS_DATA_DICTIONARY.md`](docs/FARS_DATA_DICTIONARY.md).
3. From GDOT's public directory: current `Traffic_Tabular.zip`; inspect its internal file types/columns and year range. Download `Traffic_GeoDatabase.zip` only if geometry or segment IDs are needed. Note whether stable road/segment IDs overlap with any crash export fields.
4. One county boundary file (TIGER/Line, chosen vintage) with county GEOID/FIPS.

The first validation gate is satisfied for a **fatal-crash MVP** through FARS. The broader all-crash RoadLens experience remains gated on the present-day GDOT export and field check.

## County map boundaries (acquired)

- Source: [U.S. Census Bureau 2025 Cartographic Boundary Files](https://www2.census.gov/geo/tiger/GENZ2025/shp/), national counties at 1:500,000 scale.
- Raw archive: `data/raw/geography/cb_2025_us_county_500k.zip` (official Census ZIP; retrieved November 30, 2026; size and SHA-256 in `data/raw/geography/source-manifest.json`).
- Browser-ready file: `public/geo/georgia-counties.geojson` (159 Georgia features keyed by five-character Census GEOID/FIPS). The preparation script keeps state FIPS `13` only, rounds the already generalized 1:500,000 boundary coordinates to five decimals, and writes GeoJSON.
- Reproduce: `python3 scripts/prepare_county_geometry.py`.
- The polygons are for county choropleth display and hover/click selection. FARS county fields, not crash point-in-polygon operations, assign each crash to a county.
