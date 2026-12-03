import { crashes, countyOptions, roadVintages } from "@/lib/data";
import type { RoadLensResponse } from "@/lib/data";

export type MetricsFilters = { year: string; county: string; functionalClass: string };

/** Shared deterministic calculation used by the dashboard API and grounded AI. */
export function calculateRoadLensMetrics(filters: MetricsFilters): RoadLensResponse {
  const filtered = crashes.filter((row) =>
    (filters.year === "all" || String(row.year) === filters.year) &&
    (filters.county === "all" || row.county_fips === filters.county) &&
    (filters.functionalClass === "all" || String(row.functional_class_code) === filters.functionalClass)
  );

  const years = new Map<number, { year: number; data_vintage: string; fatal_crashes: number; fatalities: number }>();
  const countyMap = new Map<string, { county_fips: string; county_name: string; fatal_crashes: number; fatalities: number }>();
  const classMap = new Map<string, { year: number; functional_class_code: number | null; functional_class: string; fatal_crashes: number; fatalities: number }>();
  let mappedCrashes = 0;
  let totalFatalities = 0;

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
    totalFatalities += fatalities;
  }

  const countyById = new Map([...countyMap].map(([id, row]) => [id, row]));
  const countyRows = countyOptions.map((option) => countyById.get(option.county_fips) ?? {
    county_fips: option.county_fips,
    county_name: option.county_name,
    fatal_crashes: 0,
    fatalities: 0,
  }).sort((a, b) => a.county_name.localeCompare(b.county_name));

  return {
    filters: { year: filters.year, county: filters.county, functionalClass: filters.functionalClass },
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
  };
}
