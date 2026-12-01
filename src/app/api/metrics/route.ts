import { NextRequest, NextResponse } from "next/server";
import { crashes, countyOptions, roadVintages } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const yearFilter = params.get("year") ?? "all";
  const countyFilter = params.get("county") ?? "all";
  const classFilter = params.get("class") ?? "all";
  const filtered = crashes.filter((row) =>
    (yearFilter === "all" || String(row.year) === yearFilter) &&
    (countyFilter === "all" || row.county_fips === countyFilter) &&
    (classFilter === "all" || String(row.functional_class_code) === classFilter)
  );

  const years = new Map<number, { year: number; data_vintage: string; fatal_crashes: number; fatalities: number }>();
  const countyMap = new Map<string, { county_fips: string; county_name: string; fatal_crashes: number; fatalities: number }>();
  const classMap = new Map<string, { year: number; functional_class_code: number | null; functional_class: string; fatal_crashes: number; fatalities: number }>();
  let mappedCrashes = 0;

  for (const row of filtered) {
    const year = Number(row.year);
    const fatalities = Number(row.fatalities);
    const yearly = years.get(year) ?? { year, data_vintage: roadVintages[year], fatal_crashes: 0, fatalities: 0 };
    yearly.fatal_crashes += 1;
    yearly.fatalities += fatalities;
    years.set(year, yearly);

    if (row.county_fips && row.county_name) {
      const county = countyMap.get(row.county_fips) ?? {
        county_fips: row.county_fips,
        county_name: row.county_name,
        fatal_crashes: 0,
        fatalities: 0,
      };
      county.fatal_crashes += 1;
      county.fatalities += fatalities;
      countyMap.set(row.county_fips, county);
    }

    const classKey = `${year}:${row.functional_class_code ?? "missing"}:${row.functional_class}`;
    const roadClass = classMap.get(classKey) ?? {
      year,
      functional_class_code: row.functional_class_code,
      functional_class: row.functional_class,
      fatal_crashes: 0,
      fatalities: 0,
    };
    roadClass.fatal_crashes += 1;
    roadClass.fatalities += fatalities;
    classMap.set(classKey, roadClass);

    if (row.latitude !== null && row.longitude !== null) mappedCrashes += 1;
  }

  const countyById = new Map([...countyMap].map(([id, row]) => [id, row]));
  const countyRows = countyOptions.map((option) => countyById.get(option.county_fips) ?? {
    county_fips: option.county_fips,
    county_name: option.county_name,
    fatal_crashes: 0,
    fatalities: 0,
  }).sort((a, b) => a.county_name.localeCompare(b.county_name));
  const totalFatalities = filtered.reduce((sum, row) => sum + Number(row.fatalities), 0);

  return NextResponse.json({
    filters: { year: yearFilter, county: countyFilter, functionalClass: classFilter },
    totals: {
      fatal_crashes: filtered.length,
      fatalities: totalFatalities,
      counties_with_cases: countyMap.size,
      mapped_crashes: mappedCrashes,
      location_coverage: filtered.length ? mappedCrashes / filtered.length : 0,
    },
    yearly: [...years.values()].sort((a, b) => a.year - b.year),
    counties: countyRows,
    county_options: countyOptions,
    functional_classes: [...classMap.values()].sort((a, b) =>
      a.year - b.year || (a.functional_class_code ?? 0) - (b.functional_class_code ?? 0)
    ),
  }, { headers: { "Cache-Control": "no-store" } });
}
