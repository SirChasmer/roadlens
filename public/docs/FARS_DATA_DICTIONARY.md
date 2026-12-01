# FARS application dataset dictionary

Source data are the official NHTSA FARS National CSV archives for 2020–2024. The pipeline reads only the crash-level `accident.csv` table. No person-level or vehicle-level data are included in processed outputs.

## Crash-level file: `data/processed/fars/crashes.json`

One JSON object per unique fatal crash, sorted by year/date/case identifier.

| Output field | Type | Source / transformation |
|---|---|---|
| `crash_id` | string | Composite key `${year}-${ST_CASE}`. Uniqueness is checked across the output. |
| `case_id` | string | FARS `ST_CASE`, kept as text to preserve identifier formatting. |
| `year` | integer | FARS `YEAR`; must match the year of the source annual archive. |
| `data_vintage` | string | `Final FARS` for 2020–2023; `Annual Report File (preliminary)` for 2024. ARF data may be revised in a later final release. |
| `date` | `YYYY-MM-DD` string | Validated Gregorian date assembled from FARS `YEAR`, `MONTH`, and `DAY`. |
| `county_fips` | string or null | FARS `COUNTY` code accepted only when it is one of Georgia's official 159 county codes; normalized to `13` + three-digit county code. Sentinel, reserved, blank, and invalid values become null. Codes 041 and 203 are omitted in the GDOT reference and explicitly rejected. No such records occur in the five source files. |
| `county_name` | string or null | `COUNTYNAME` with trailing numeric code removed; null when the county code/name is not usable. |
| `latitude` | number or null | FARS `LATITUDE`; retained only when finite and inside both valid degree ranges and GDOT's Georgia bounds. |
| `longitude` | number or null | FARS `LONGITUD`; same validation as latitude. Both coordinates are null together when the pair is missing or invalid. |
| `functional_class_code` | integer or null | FARS `FUNC_SYS`, retaining the source code. |
| `functional_class` | string | Normalized label mapped from `FUNC_SYS` code; see class codes below. Unrecognized codes are kept with an explicit “Unmapped FARS code” label. |
| `fatalities` | integer | FARS `FATALS`, the number of people killed in that crash. Positive values required. This is not the fatal-crash count. |

## Aggregated files

- `yearly.json`: one row per year; `fatal_crashes` counts crash records, `fatalities` sums `FATALS`, and missing coordinate/county fields are counted separately. Includes `data_vintage` so 2024 is visibly distinguished as preliminary ARF data.
- `counties.json`: one row per county FIPS for the full five-year period, with crash and fatality totals.
- `county-year.json`: one row per observed county/year combination, with crash and fatality totals.
- `functional-class.json`: one row per observed year/function-code combination, with crash and fatality totals.
- `validation.json`: source scan counts, per-year exclusions and missing/invalid field counts, plus aggregate output reconciliation totals.

All aggregated files contain counts only; no rates are calculated. `fatal_crashes` counts crash records; `fatalities` sums the people killed per crash. They are not interchangeable. County aggregates require a valid county FIPS, while statewide/year totals retain records with missing county values. The pipeline checks county/year reconciliation separately for crashes and fatalities.

## Audit coverage

- County code validation uses the explicit official Georgia code set. Source sentinels 000/997/998/999, reserved codes 041/203, and other invalid codes are counted separately in `validation.json`; none occur in these records.
- Coordinates are classified as valid, missing, zero, globally out-of-range, outside documented Georgia bounds, nonnumeric, or non-finite. Invalid pairs are nulled together, but their crash records remain.
- Functional-class special values are not dropped. Code 96 and 98 are explicit categories; code 99 is retained as Unknown if present. Blank/missing and unmapped codes have explicit validation counts and labels.

## Functional class codes

| FARS `FUNC_SYS` | Normalized label |
|---:|---|
| 1 | Interstate |
| 2 | Other Freeways and Expressways |
| 3 | Other Principal Arterial |
| 4 | Minor Arterial |
| 5 | Major Collector |
| 6 | Minor Collector |
| 7 | Local |
| 96 | Trafficway Not in State Inventory |
| 98 | Not Reported |
| 99 | Unknown |

Numeric codes are used as the stable mapping because display labels vary slightly between annual file releases. The mapping follows the FARS annual coding documentation; unknown codes remain visible rather than being silently discarded. This extract contains two code-96 rows and one code-98 row; no code-99, blank/missing, or unmapped rows.
