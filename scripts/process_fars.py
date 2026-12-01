#!/usr/bin/env python3
"""Create a small, reproducible Georgia FARS crash dataset from NHTSA ZIPs.

Uses only Python's standard library. It reads only the crash-level accident.csv
table from each national ZIP, so person and vehicle tables are never extracted.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
import re
import zipfile
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple


YEARS = range(2020, 2025)
STATE_CODE = "13"
STATE_NAME = "GEORGIA"
RETRIEVED = "2026-11-30"

SOURCE_URL = (
    "https://static.nhtsa.gov/nhtsa/downloads/FARS/"
    "{year}/National/FARS{year}NationalCSV.zip"
)

# GDOT crash reporting geographic extents, used as a conservative state-boundary
# quality check on coordinates supplied in the Georgia FARS records.
GA_LAT_MIN = 30.3575
GA_LAT_MAX = 34.9996
GA_LON_MIN = -85.6082
GA_LON_MAX = -80.6960

REQUIRED_COLUMNS = {
    "STATE",
    "STATENAME",
    "ST_CASE",
    "COUNTY",
    "COUNTYNAME",
    "MONTH",
    "DAY",
    "YEAR",
    "LATITUDE",
    "LONGITUD",
    "FUNC_SYS",
    "FUNC_SYSNAME",
    "FATALS",
}

FUNCTIONAL_CLASS_NAMES = {
    1: "Interstate",
    2: "Other Freeways and Expressways",
    3: "Other Principal Arterial",
    4: "Minor Arterial",
    5: "Major Collector",
    6: "Minor Collector",
    7: "Local",
    96: "Trafficway Not in State Inventory",
    98: "Not Reported",
    99: "Unknown",
}

# Georgia's published county FIPS list has 159 entries. Codes 041 and 203 are
# reserved/omitted; accepting every integer in a broad FIPS range would map
# these non-county values into plausible-looking GEOIDs.
VALID_GA_COUNTY_CODES = set(range(1, 322, 2)) - {41, 203}

DATA_VINTAGE = {
    year: ("Annual Report File (preliminary)" if year == 2024 else "Final FARS")
    for year in YEARS
}


def clean_header(value: str) -> str:
    # 2021 and 2022 files carry a UTF-8 BOM, while FARS CSV text otherwise
    # contains Windows-1252 bytes. Decoding as cp1252 displays that BOM as ï»¿.
    return value.lstrip("\ufeff").removeprefix("ï»¿").strip()


def clean_value(value: Optional[str]) -> str:
    return (value or "").strip()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def archive_accident_rows(archive_path: Path) -> Tuple[Iterable[Dict[str, str]], zipfile.ZipFile]:
    """Open the accident table and return a streaming reader plus its ZIP handle."""
    archive = zipfile.ZipFile(archive_path)
    accident_members = [
        name for name in archive.namelist() if name.lower().endswith("/accident.csv")
    ]
    if len(accident_members) != 1:
        archive.close()
        raise ValueError(
            f"Expected one accident.csv in {archive_path.name}; found {len(accident_members)}"
        )

    binary_stream = archive.open(accident_members[0])
    text_stream = io.TextIOWrapper(binary_stream, encoding="cp1252", newline="")
    reader = csv.DictReader(text_stream)
    if not reader.fieldnames:
        archive.close()
        raise ValueError(f"Missing CSV header in {archive_path.name}")
    reader.fieldnames = [clean_header(name) for name in reader.fieldnames]
    missing_columns = sorted(REQUIRED_COLUMNS - set(reader.fieldnames))
    if missing_columns:
        archive.close()
        raise ValueError(
            f"{archive_path.name} is missing required accident.csv columns: "
            + ", ".join(missing_columns)
        )
    return reader, archive


def parse_int(value: str) -> Optional[int]:
    value = clean_value(value)
    if not value:
        return None
    try:
        return int(value)
    except ValueError:
        try:
            number = float(value)
            if math.isfinite(number) and number.is_integer():
                return int(number)
        except ValueError:
            pass
    return None


def normalize_county(value: str, county_name: str) -> Tuple[Optional[str], Optional[str]]:
    code = parse_int(value)
    if code not in VALID_GA_COUNTY_CODES:
        return None, None
    name = re.sub(r"\s*\(\s*\d+\s*\)\s*$", "", clean_value(county_name)).strip()
    if not name or name.upper() in {"UNKNOWN", "NOT REPORTED", "NOT APPLICABLE", "OTHER"}:
        return None, None
    return f"13{code:03d}", name


def normalize_coordinates(lat_value: str, lon_value: str) -> Tuple[Optional[float], Optional[float], str]:
    lat_text = clean_value(lat_value)
    lon_text = clean_value(lon_value)
    if not lat_text or not lon_text:
        return None, None, "missing"
    try:
        lat = float(lat_text)
        lon = float(lon_text)
    except ValueError:
        return None, None, "non_numeric"
    if not math.isfinite(lat) or not math.isfinite(lon):
        return None, None, "non_finite"
    if lat == 0 or lon == 0:
        return None, None, "zero"
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None, None, "global_out_of_range"
    if not (GA_LAT_MIN <= lat <= GA_LAT_MAX and GA_LON_MIN <= lon <= GA_LON_MAX):
        return None, None, "outside_georgia_bounds"
    return lat, lon, "valid"


def parse_crash_date(row: Dict[str, str], source_year: int) -> Optional[str]:
    year = parse_int(clean_value(row.get("YEAR", "")))
    month = parse_int(clean_value(row.get("MONTH", "")))
    day = parse_int(clean_value(row.get("DAY", "")))
    if year != source_year or month is None or day is None:
        return None
    try:
        return date(year, month, day).isoformat()
    except ValueError:
        return None


def compact_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as stream:
        json.dump(value, stream, ensure_ascii=False, separators=(",", ":"))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    root_default = Path(__file__).resolve().parents[1]
    parser.add_argument("--root", type=Path, default=root_default)
    args = parser.parse_args()
    root = args.root.resolve()
    raw_dir = root / "data" / "raw" / "fars"
    output_dir = root / "data" / "processed" / "fars"

    crashes: List[Dict[str, object]] = []
    manifest_sources = []
    validation_years = []
    total_national_rows = 0

    for year in YEARS:
        archive_path = raw_dir / f"FARS{year}NationalCSV.zip"
        if not archive_path.is_file():
            raise FileNotFoundError(f"Required official NHTSA archive is missing: {archive_path}")

        with zipfile.ZipFile(archive_path) as archive:
            corrupt_member = archive.testzip()
            if corrupt_member:
                raise ValueError(f"Corrupt member {corrupt_member} in {archive_path.name}")

        rows, archive = archive_accident_rows(archive_path)
        national_rows = 0
        georgia_source_rows = 0
        excluded_other_states = 0
        excluded_invalid_id = 0
        excluded_invalid_date = 0
        excluded_invalid_fatalities = 0
        duplicate_ids = 0
        county_missing = 0
        county_reserved_code_counts = Counter()
        county_special_code_counts = Counter()
        county_other_invalid_code_counts = Counter()
        county_source_codes_seen = set()
        coordinate_missing = 0
        coordinate_invalid = 0
        coordinate_zero = 0
        coordinate_global_out_of_range = 0
        coordinate_outside_georgia_bounds = 0
        coordinate_non_numeric = 0
        coordinate_non_finite = 0
        unknown_function_classes = 0
        functional_code_counts = Counter()
        keys_seen = set()
        year_crashes: List[Dict[str, object]] = []

        try:
            for row in rows:
                national_rows += 1
                if clean_value(row.get("STATE", "")) != STATE_CODE:
                    excluded_other_states += 1
                    continue
                if clean_value(row.get("STATENAME", "")).upper() != STATE_NAME:
                    raise ValueError(
                        f"State code/name mismatch in {archive_path.name}: "
                        f"{row.get('STATE')!r}/{row.get('STATENAME')!r}"
                    )

                georgia_source_rows += 1
                source_case_id = clean_value(row.get("ST_CASE", ""))
                if not source_case_id or not source_case_id.isdigit():
                    excluded_invalid_id += 1
                    continue
                unique_key = (year, source_case_id)
                if unique_key in keys_seen:
                    duplicate_ids += 1
                    continue
                keys_seen.add(unique_key)

                crash_date = parse_crash_date(row, year)
                if crash_date is None:
                    excluded_invalid_date += 1
                    continue

                fatalities = parse_int(clean_value(row.get("FATALS", "")))
                if fatalities is None or fatalities <= 0:
                    excluded_invalid_fatalities += 1
                    continue

                county_source_code = clean_value(row.get("COUNTY", "")) or "(blank)"
                county_code = parse_int(county_source_code)
                if county_source_code != "(blank)":
                    county_source_codes_seen.add(county_source_code)
                if county_code in {0, 997, 998, 999}:
                    county_special_code_counts[str(county_code)] += 1
                elif county_code in {41, 203}:
                    county_reserved_code_counts[str(county_code)] += 1
                elif county_code not in VALID_GA_COUNTY_CODES:
                    county_other_invalid_code_counts[county_source_code] += 1
                county_fips, county_name = normalize_county(
                    row.get("COUNTY", ""), row.get("COUNTYNAME", "")
                )
                if county_fips is None:
                    county_missing += 1

                latitude, longitude, coordinate_status = normalize_coordinates(
                    row.get("LATITUDE", ""), row.get("LONGITUD", "")
                )
                if coordinate_status == "missing":
                    coordinate_missing += 1
                elif coordinate_status != "valid":
                    coordinate_invalid += 1
                    if coordinate_status == "zero":
                        coordinate_zero += 1
                    elif coordinate_status == "global_out_of_range":
                        coordinate_global_out_of_range += 1
                    elif coordinate_status == "outside_georgia_bounds":
                        coordinate_outside_georgia_bounds += 1
                    elif coordinate_status == "non_numeric":
                        coordinate_non_numeric += 1
                    elif coordinate_status == "non_finite":
                        coordinate_non_finite += 1
                if coordinate_status != "valid":
                    # Missing/invalid location does not remove a crash from counts.
                    latitude = longitude = None

                functional_code = parse_int(clean_value(row.get("FUNC_SYS", "")))
                functional_source_code = clean_value(row.get("FUNC_SYS", "")) or "(blank)"
                functional_code_counts[functional_source_code] += 1
                if functional_code is not None:
                    functional_class = FUNCTIONAL_CLASS_NAMES.get(
                        functional_code, f"Unmapped FARS code {functional_code}"
                    )
                    if functional_code not in FUNCTIONAL_CLASS_NAMES:
                        unknown_function_classes += 1
                else:
                    functional_class = "Not Reported"
                    unknown_function_classes += 1

                year_crashes.append(
                    {
                        "crash_id": f"{year}-{source_case_id}",
                        "case_id": source_case_id,
                        "year": year,
                        "data_vintage": DATA_VINTAGE[year],
                        "date": crash_date,
                        "county_fips": county_fips,
                        "county_name": county_name,
                        "latitude": latitude,
                        "longitude": longitude,
                        "functional_class_code": functional_code,
                        "functional_class": functional_class,
                        "fatalities": fatalities,
                    }
                )
        finally:
            archive.close()

        year_crashes.sort(key=lambda record: (record["date"], record["crash_id"]))
        crashes.extend(year_crashes)
        fatality_total = sum(int(record["fatalities"]) for record in year_crashes)
        processed_count = len(year_crashes)
        exclusions = (
            excluded_invalid_id
            + excluded_invalid_date
            + excluded_invalid_fatalities
            + duplicate_ids
        )

        validation_years.append(
            {
                "year": year,
                "data_vintage": DATA_VINTAGE[year],
                "national_accident_records": national_rows,
                "non_georgia_records_excluded": excluded_other_states,
                "georgia_source_records": georgia_source_rows,
                "fatal_crashes_processed": processed_count,
                "fatalities_processed": fatality_total,
                "missing_county_identifiers": county_missing,
                "missing_coordinate_pairs": coordinate_missing,
                "invalid_coordinate_pairs": coordinate_invalid,
                "zero_coordinate_pairs": coordinate_zero,
                "global_out_of_range_coordinate_pairs": coordinate_global_out_of_range,
                "outside_georgia_bounds_coordinate_pairs": coordinate_outside_georgia_bounds,
                "non_numeric_coordinate_pairs": coordinate_non_numeric,
                "non_finite_coordinate_pairs": coordinate_non_finite,
                "invalid_crash_ids_excluded": excluded_invalid_id,
                "invalid_crash_dates_excluded": excluded_invalid_date,
                "invalid_fatality_counts_excluded": excluded_invalid_fatalities,
                "duplicate_case_records_excluded": duplicate_ids,
                "total_georgia_records_excluded": exclusions,
                "functional_class_rows_unmapped_or_missing": unknown_function_classes,
                "distinct_source_county_codes": len(county_source_codes_seen),
                "reserved_county_codes_present": dict(sorted(county_reserved_code_counts.items())),
                "special_or_unknown_county_codes_present": dict(sorted(county_special_code_counts.items())),
                "other_invalid_county_codes_present": dict(sorted(county_other_invalid_code_counts.items())),
                "source_functional_class_code_counts": dict(sorted(functional_code_counts.items())),
            }
        )
        total_national_rows += national_rows
        manifest_sources.append(
            {
                "year": year,
                "data_vintage": DATA_VINTAGE[year],
                "file": archive_path.relative_to(root).as_posix(),
                "url": SOURCE_URL.format(year=year),
                "retrieved": RETRIEVED,
                "sha256": sha256_file(archive_path),
                "bytes": archive_path.stat().st_size,
                "zip_test": "passed",
                "selected_member": f"FARS{year}NationalCSV/accident.csv",
            }
        )

    crashes.sort(key=lambda record: (record["year"], record["date"], record["crash_id"]))

    county_by_year: Dict[Tuple[int, str], Dict[str, object]] = {}
    county_totals: Dict[str, Dict[str, object]] = {}
    yearly_totals: Dict[int, Dict[str, object]] = {}
    functional_totals: Dict[Tuple[int, Optional[int], str], Dict[str, object]] = {}
    duplicate_output_ids = Counter(record["crash_id"] for record in crashes)
    if any(count != 1 for count in duplicate_output_ids.values()):
        raise ValueError("Output contains duplicate crash_id values")

    for record in crashes:
        year = int(record["year"])
        fatalities = int(record["fatalities"])
        yearly = yearly_totals.setdefault(
            year,
            {
                "year": year,
                "data_vintage": DATA_VINTAGE[year],
                "fatal_crashes": 0,
                "fatalities": 0,
                "crashes_missing_coordinates": 0,
                "crashes_missing_county": 0,
            },
        )
        yearly["fatal_crashes"] += 1
        yearly["fatalities"] += fatalities
        if record["latitude"] is None or record["longitude"] is None:
            yearly["crashes_missing_coordinates"] += 1
        if record["county_fips"] is None:
            yearly["crashes_missing_county"] += 1

        county_fips = record["county_fips"]
        if county_fips is not None:
            county_key = (year, str(county_fips))
            county_year = county_by_year.setdefault(
                county_key,
                {
                    "year": year,
                    "county_fips": str(county_fips),
                    "county_name": record["county_name"],
                    "fatal_crashes": 0,
                    "fatalities": 0,
                },
            )
            county_year["fatal_crashes"] += 1
            county_year["fatalities"] += fatalities

            county_total = county_totals.setdefault(
                str(county_fips),
                {
                    "county_fips": str(county_fips),
                    "county_name": record["county_name"],
                    "fatal_crashes": 0,
                    "fatalities": 0,
                },
            )
            county_total["fatal_crashes"] += 1
            county_total["fatalities"] += fatalities

        function_key = (
            year,
            record["functional_class_code"],
            str(record["functional_class"]),
        )
        functional = functional_totals.setdefault(
            function_key,
            {
                "year": year,
                "functional_class_code": record["functional_class_code"],
                "functional_class": record["functional_class"],
                "fatal_crashes": 0,
                "fatalities": 0,
            },
        )
        functional["fatal_crashes"] += 1
        functional["fatalities"] += fatalities

    yearly_stats = [yearly_totals[year] for year in sorted(yearly_totals)]
    county_year_stats = sorted(
        county_by_year.values(), key=lambda row: (row["year"], row["county_fips"])
    )
    county_stats = sorted(county_totals.values(), key=lambda row: row["county_fips"])
    functional_class_stats = sorted(
        functional_totals.values(),
        key=lambda row: (
            row["year"],
            row["functional_class_code"] is None,
            row["functional_class_code"] or 0,
        ),
    )

    # Aggregates must reconcile to the crash-level data. Missing county values
    # remain in yearly totals but cannot be assigned to county aggregates.
    if sum(row["fatal_crashes"] for row in yearly_stats) != len(crashes):
        raise ValueError("Yearly fatal-crash totals do not reconcile")
    if sum(row["fatalities"] for row in yearly_stats) != sum(
        int(record["fatalities"]) for record in crashes
    ):
        raise ValueError("Yearly fatality totals do not reconcile")
    if sum(row["fatal_crashes"] for row in functional_class_stats) != len(crashes):
        raise ValueError("Functional-class fatal-crash totals do not reconcile")
    if sum(row["fatal_crashes"] for row in county_year_stats) + sum(
        row["crashes_missing_county"] for row in yearly_stats
    ) != len(crashes):
        raise ValueError("County-year crash totals do not reconcile")
    missing_county_fatalities = sum(
        int(record["fatalities"])
        for record in crashes
        if record["county_fips"] is None
    )
    if sum(row["fatalities"] for row in county_year_stats) + missing_county_fatalities != sum(
        int(record["fatalities"]) for record in crashes
    ):
        raise ValueError("County-year fatalities do not reconcile")
    if sum(row["fatal_crashes"] for row in county_stats) + sum(
        row["crashes_missing_county"] for row in yearly_stats
    ) != len(crashes):
        raise ValueError("County fatal-crash totals do not reconcile")
    if sum(row["fatalities"] for row in county_stats) + missing_county_fatalities != sum(
        int(record["fatalities"]) for record in crashes
    ):
        raise ValueError("County fatalities do not reconcile")
    if sum(row["fatal_crashes"] for row in yearly_stats) != sum(
        row["fatal_crashes"] for row in county_stats
    ) + sum(row["crashes_missing_county"] for row in yearly_stats):
        raise ValueError("Year and county fatal-crash totals differ")
    if sum(row["fatalities"] for row in yearly_stats) != sum(
        row["fatalities"] for row in county_stats
    ) + missing_county_fatalities:
        raise ValueError("Year and county fatality totals differ")
    if len(VALID_GA_COUNTY_CODES) != 159:
        raise ValueError("The configured Georgia county FIPS reference set is not 159 codes")
    if not set(county_totals).issubset(
        {f"13{code:03d}" for code in VALID_GA_COUNTY_CODES}
    ):
        raise ValueError("County aggregates include a code outside the official Georgia set")

    output_dir.mkdir(parents=True, exist_ok=True)
    compact_json(output_dir / "crashes.json", crashes)
    compact_json(output_dir / "county-year.json", county_year_stats)
    compact_json(output_dir / "counties.json", county_stats)
    compact_json(output_dir / "yearly.json", yearly_stats)
    compact_json(output_dir / "functional-class.json", functional_class_stats)

    compact_json(
        raw_dir / "source-manifest.json",
        {
            "source": "NHTSA Fatality Analysis Reporting System (FARS), National CSV annual packages",
            "retrieved": RETRIEVED,
            "years": manifest_sources,
            "documentation": [
                {
                    "title": "Fatality Analysis Reporting System Analytical User's Manual, 1975-2024",
                    "url": "https://rosap.ntl.bts.gov/view/dot/89797",
                },
                {
                    "title": "2024 FARS/CRSS Coding and Validation Manual",
                    "url": "https://rosap.ntl.bts.gov/view/dot/89795",
                },
            ],
        },
    )
    compact_json(
        output_dir / "validation.json",
        {
            "dataset": "Georgia FARS fatal crashes, 2020-2024",
            "processed_at": RETRIEVED,
            "all_five_years_processed": [row["year"] for row in validation_years]
            == list(YEARS),
            "national_accident_records_scanned": total_national_rows,
            "years": validation_years,
            "output": {
                "fatal_crash_records": len(crashes),
                "fatalities": sum(int(record["fatalities"]) for record in crashes),
                "county_fips_values": len(county_totals),
                "official_ga_county_fips_codes": len(VALID_GA_COUNTY_CODES),
                "all_aggregated_county_fips_are_official": set(county_totals).issubset(
                    {f"13{code:03d}" for code in VALID_GA_COUNTY_CODES}
                ),
                "county_crash_count_reconciles": sum(row["fatal_crashes"] for row in county_stats)
                + sum(row["crashes_missing_county"] for row in yearly_stats)
                == len(crashes),
                "county_fatality_count_reconciles": sum(row["fatalities"] for row in county_stats)
                + missing_county_fatalities
                == sum(int(record["fatalities"]) for record in crashes),
                "year_crash_count_reconciles": sum(row["fatal_crashes"] for row in yearly_stats)
                == len(crashes),
                "year_fatality_count_reconciles": sum(row["fatalities"] for row in yearly_stats)
                == sum(int(record["fatalities"]) for record in crashes),
                "county_year_rows": len(county_year_stats),
                "year_rows": len(yearly_stats),
                "functional_class_rows": len(functional_class_stats),
                "duplicate_output_crash_ids": sum(
                    count - 1 for count in duplicate_output_ids.values() if count > 1
            ),
            },
        },
    )

    print(json.dumps({
        "years": [
            {
                key: row[key]
                for key in (
                    "year", "data_vintage", "fatal_crashes_processed", "fatalities_processed",
                    "missing_county_identifiers", "missing_coordinate_pairs",
                    "invalid_coordinate_pairs", "zero_coordinate_pairs",
                    "global_out_of_range_coordinate_pairs", "outside_georgia_bounds_coordinate_pairs",
                    "distinct_source_county_codes", "reserved_county_codes_present",
                    "special_or_unknown_county_codes_present", "other_invalid_county_codes_present",
                    "source_functional_class_code_counts", "functional_class_rows_unmapped_or_missing",
                    "total_georgia_records_excluded",
                )
            }
            for row in validation_years
        ],
        "output": {
            "crashes": len(crashes),
            "fatalities": sum(int(record["fatalities"]) for record in crashes),
            "county_fips": len(county_totals),
            "official_county_fips_codes": len(VALID_GA_COUNTY_CODES),
            "files": [path.name for path in sorted(output_dir.glob("*.json"))],
        },
    }, indent=2))


if __name__ == "__main__":
    main()
