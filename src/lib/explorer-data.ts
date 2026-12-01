import countiesJson from "../../data/processed/fars/counties.json";
import countyYearJson from "../../data/processed/fars/county-year.json";
import yearlyJson from "../../data/processed/fars/yearly.json";

const years = yearlyJson.map((row) => row.year);

export type ExplorerYear = (typeof yearlyJson)[number];
export type ExplorerCountyYear = {
  year: number;
  fatal_crashes: number;
  fatalities: number;
  statewide_crash_share: number;
  data_vintage: string;
};
export type ExplorerCounty = {
  county_fips: string;
  county_name: string;
  years: ExplorerCountyYear[];
};
export type ExplorerData = {
  years: ExplorerYear[];
  counties: ExplorerCounty[];
  county_count: number;
  max_county_crashes: number;
};

/** Assemble the existing, reproducible FARS aggregates without rescanning crash rows. */
export function getExplorerData(): ExplorerData {
  const byCountyYear = new Map(
    countyYearJson.map((row) => [`${row.county_fips}:${row.year}`, row] as const),
  );

  const counties: ExplorerCounty[] = countiesJson.map((county) => ({
    county_fips: county.county_fips,
    county_name: county.county_name,
    years: yearlyJson.map((stateYear) => {
      const observed = byCountyYear.get(`${county.county_fips}:${stateYear.year}`);
      const fatalCrashes = observed?.fatal_crashes ?? 0;
      return {
        year: stateYear.year,
        fatal_crashes: fatalCrashes,
        fatalities: observed?.fatalities ?? 0,
        statewide_crash_share: stateYear.fatal_crashes
          ? fatalCrashes / stateYear.fatal_crashes
          : 0,
        data_vintage: stateYear.data_vintage,
      };
    }),
  }));

  const allFips = new Set(counties.map((county) => county.county_fips));
  if (allFips.size !== 159 || yearlyJson.length !== 5 || years.join(",") !== "2020,2021,2022,2023,2024") {
    throw new Error("RoadLens Explorer expects five annual summaries and 159 Georgia counties.");
  }

  const maxCountyCrashes = Math.max(...counties.flatMap((county) =>
    county.years.map((row) => row.fatal_crashes),
  ));

  return {
    years: yearlyJson,
    counties,
    county_count: counties.length,
    max_county_crashes: maxCountyCrashes,
  };
}
