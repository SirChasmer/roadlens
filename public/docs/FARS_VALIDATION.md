# Georgia FARS processing and validation

**Prepared:** 2026-11-30
**Dataset:** Georgia fatal motor-vehicle crashes, calendar years 2020–2024
**Source:** NHTSA FARS annual National CSV archives (official downloads; archive details and hashes in [`../data/raw/fars/source-manifest.json`](../data/raw/fars/source-manifest.json)).

**2024 vintage:** the 2024 archive is the NHTSA **Annual Report File (ARF), preliminary** release. It is tagged on each 2024 crash record and yearly summary as `Annual Report File (preliminary)`. NHTSA defines an ARF as data published annually before Final FARS; it must not be described as final. Years 2020–2023 are Final FARS. See [NHTSA's ARF definition](https://www.nhtsa.gov/resources-guide/glossary-highway-safety-terms-and-definitions) and [2024 FARS download directory](https://www.nhtsa.gov/file-downloads?p=nhtsa%2Fdownloads%2FFARS%2F2024%2FNational%2F).

## Reproduce

From the repository root, run:

```sh
python3 scripts/process_fars.py
```

The script uses only Python's standard library. It tests each ZIP archive, reads only `FARS{year}NationalCSV/accident.csv`, and writes the compact application JSON files in `data/processed/fars/`. It does not extract person or vehicle tables. The machine-readable run summary is `data/processed/fars/validation.json`.

## Results

Each crash row represents one unique FARS case (`year` + `ST_CASE`). “Fatal crashes” counts rows; “fatalities” sums the FARS `FATALS` field. These are different measures.

| Year | Georgia fatal crashes | Fatalities | Missing coordinate pairs | Invalid coordinate pairs | Missing county IDs | Georgia records excluded | Duplicate case rows |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 2020 | 1,517 | 1,658 | 0 | 0 | 0 | 0 | 0 |
| 2021 | 1,681 | 1,809 | 0 | 0 | 0 | 0 | 0 |
| 2022 | 1,677 | 1,796 | 0 | 0 | 0 | 0 | 0 |
| 2023 | 1,486 | 1,610 | 0 | 1 | 0 | 0 | 0 |
| 2024 | 1,312 | 1,403 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **7,673** | **8,276** | **0** | **1** | **0** | **0** | **0** |

All five archive years processed successfully. The archives contained 189,208 national `accident.csv` rows; non-Georgia rows were excluded during filtering. All 7,673 Georgia source rows produced one crash-level output row. No Georgia record was dropped for an invalid case ID, date, fatality count, or duplicate case key. One 2023 location had latitude `77.7777` and longitude `777.7777`, outside valid coordinate ranges; that crash remains in crash, county, year, and functional-class counts, with `latitude` and `longitude` set to null. There were no blank coordinate pairs or missing county identifiers. All 159 Georgia counties appear in the output.

The script's coordinate QC requires a finite latitude/longitude pair within global degree limits and GDOT's documented Georgia bounds (latitude 30.3575–34.9996; longitude -85.6082–-80.6960; [GDOT crash location manual](https://crashmanual.dot.ga.gov/SectionContent/CrashLocation)). This is a quality screen, not a correction or geocoding operation.

## Final field-quality audit

### County FIPS

FARS `COUNTY` is a three-digit Georgia county code; the pipeline prefixes state FIPS `13` and left-pads to three digits (for example, source `1` becomes county GEOID `13001`). The accepted reference set is the 159 codes in the [GDOT Georgia County FIPS list](https://www.dot.ga.gov/DriveSmart/MapsData/Documents/Statewide/CountyFIPS_GDOTDistricts_Map.pdf#page=1). That list explicitly omits `041` and `203`. The source codes in the five FARS files cover all 159 official codes across the combined period; none of the records contains 041, 203, sentinel codes `000`, `997`, `998`, or `999`, blank county values, or any other non-county/invalid code. No record was incorrectly placed into a county. The processor now rejects any code outside the explicit Georgia set before making a GEOID. County FIPS output uses the Census convention of a two-digit state code plus three-digit county code ([Census GEOIDs](https://www.census.gov/programs-surveys/geography/guidance/geo-identifiers.html)).

### Coordinates

Across the five years there are **0 missing coordinate pairs**, **0 zero-coordinate pairs**, and **0 additional points outside GDOT's Georgia bounds**. One 2023 row (case `130056`) contains latitude `77.7777` and longitude `777.7777`, outside valid global degree ranges and the Georgia bounds. It remains in crash counts with both coordinates null. No retained or otherwise in-range pair fell outside the Georgia bounds; plausible input extents among retained coordinates are latitude 30.37306–34.99498 and longitude -85.55862–-80.84670. The 2023 outlier is not moved or repaired.

### Functional classification

FARS `FUNC_SYS` values map to the categories listed in the data dictionary and the [NHTSA FARS Analytical User's Manual](https://rosap.ntl.bts.gov/view/dot/89797). All source codes are retained in the functional-class aggregates. Across the five years, code `96` (Trafficway Not in State Inventory) occurs 2 times and code `98` (Not Reported) occurs 1 time; both remain explicit categories. Code `99` (Unknown) occurs 0 times; blank/missing functional-class values: 0; unmapped codes: 0. No category was silently dropped.

### Aggregate reconciliation

The pipeline checks both measures independently: yearly and county totals reconcile for fatal-crash rows and summed fatalities. County-year totals also reconcile to statewide year totals after accounting for any missing-county rows. In this extract no county identifiers are missing, so all 7,673 crashes and all 8,276 fatalities appear in county and yearly aggregates. The machine-readable report records the reconciliation checks. One fatal crash remains one crash row regardless of whether its `FATALS` value is one or greater.

## Reconciliation checks performed

- ZIP integrity checks passed for all five original archives.
- `(year, ST_CASE)` is unique across output; duplicate output IDs: 0.
- The processing script checks that yearly crash counts and fatality sums reconcile to crash-level rows, functional-class crash counts reconcile to all rows, and county-year counts plus any missing-county rows reconcile to all rows.
- County identifiers are present for every processed record; the output has 159 unique county FIPS values.
- Fatalities are not used as a substitute for crash counts; no crash rate is calculated.

## Published-summary cross-check

The 2020–2022 fatality sums (1,658, 1,809, 1,796) match the corresponding values in Georgia's [NHTSA FY2025 Annual Report](https://www.nhtsa.gov/sites/nhtsa.gov/files/2026-07/GA_FY25_AnnualReport-tag.pdf#page=18). For 2023, this extract's 1,610 fatalities match NHTSA's later [2024 overview of motor vehicle traffic crashes](https://rosap.ntl.bts.gov/view/dot/89790/dot_89790_DS1.pdf#page=13), whose table labels its source as FARS 2023 Final File and 2024 ARF. Georgia's FY2025 report instead lists 1,615 in the row labeled “2023 FARS [FY24]”, a five-fatality difference. The report/table vintages or definitions are not reconciled here; the source archive's count is retained without adjustment. The 2024 extract's 1,403 fatalities matches the 2024 ARF value in that NHTSA overview; it is preliminary and subject to revision.

These comparisons check fatality totals, not fatal-crash totals. The official reports cited above publish fatalities; they do not provide a matching county-level crash-row extract for this comparison.

## Limitations

- FARS is a census of fatal crashes meeting NHTSA's definition, not all police-reported crashes or nonfatal injuries. See [NHTSA's FARS overview](https://www.nhtsa.gov/crash-data-systems/fatality-analysis-reporting-system).
- 2024 is an Annual Report File/preliminary vintage, while prior years in the cited 2024 NHTSA overview are final. Later revisions could change 2024 values.
- FARS county codes are retained as a 3-digit code and prefixed with Georgia's state FIPS `13` to form a 5-character county FIPS/GEOID. No spatial county reassignment was performed.
- Roadway functional class is the FARS coded classification. It does not identify a specific route or segment and cannot be matched directly to a GDOT traffic count site from these fields alone.
- No exposure denominator was joined; crash rates are outside this dataset.
