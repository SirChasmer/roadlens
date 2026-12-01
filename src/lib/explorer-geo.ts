import type { CountyFeature } from "@/lib/data";
import type { ExplorerCounty } from "@/lib/explorer-data";

export type ExplorerMapFeature = CountyFeature & {
  properties: CountyFeature["properties"] & {
    county_fips: string;
    county_name: string;
    fatal_crashes: number;
    fatalities: number;
    statewide_crash_share: number;
  };
};

export type ExplorerMapCollection = {
  type: "FeatureCollection";
  features: ExplorerMapFeature[];
};

export function normalizeGeorgiaFips(value: string | number): string {
  const digits = String(value).trim();
  const normalized = digits.padStart(5, "0");
  if (!/^13\d{3}$/.test(normalized)) {
    throw new Error(`Invalid Georgia county GEOID/FIPS: ${digits || "(blank)"}`);
  }
  return normalized;
}

/** Join Census GEOIDs to FARS FIPS strictly by their normalized five-digit identifier. */
export function joinCountyGeometry(
  features: CountyFeature[],
  counties: ExplorerCounty[],
  year: number,
): ExplorerMapCollection {
  const summaryByFips = new Map<string, ExplorerCounty>();
  for (const county of counties) {
    const fips = normalizeGeorgiaFips(county.county_fips);
    if (summaryByFips.has(fips)) throw new Error(`Duplicate FARS county FIPS: ${fips}`);
    summaryByFips.set(fips, county);
  }

  const seen = new Set<string>();
  const joined = features.map((feature) => {
    const fips = normalizeGeorgiaFips(feature.properties.GEOID);
    const summary = summaryByFips.get(fips);
    const annual = summary?.years.find((row) => row.year === year);
    if (!summary || !annual) throw new Error(`No FARS aggregate for county FIPS ${fips}, year ${year}`);
    if (seen.has(fips)) throw new Error(`Duplicate county boundary GEOID: ${fips}`);
    seen.add(fips);

    return {
      ...feature,
      properties: {
        ...feature.properties,
        county_fips: fips,
        county_name: summary.county_name,
        fatal_crashes: annual.fatal_crashes,
        fatalities: annual.fatalities,
        statewide_crash_share: annual.statewide_crash_share,
      },
    };
  });

  if (joined.length !== 159 || seen.size !== 159 || seen.size !== summaryByFips.size) {
    throw new Error(`Expected 159 one-to-one county joins; joined ${joined.length}.`);
  }
  return { type: "FeatureCollection", features: joined };
}
