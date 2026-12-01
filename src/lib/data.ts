import crashesJson from "../../data/processed/fars/crashes.json";
import countiesJson from "../../data/processed/fars/counties.json";

export type Crash = (typeof crashesJson)[number];
export type CountySummary = (typeof countiesJson)[number] & {
  fatal_crashes: number;
  fatalities: number;
};
export type CountyFeature = {
  type: "Feature";
  properties: { GEOID: string; NAME: string; STATEFP: string; COUNTYFP: string };
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: unknown };
};
export type RoadLensResponse = {
  filters: { year: string; county: string; functionalClass: string };
  totals: {
    fatal_crashes: number;
    fatalities: number;
    counties_with_cases: number;
    mapped_crashes: number;
    location_coverage: number;
  };
  yearly: Array<{
    year: number;
    data_vintage: string;
    fatal_crashes: number;
    fatalities: number;
  }>;
  counties: CountySummary[];
  county_options: typeof countiesJson;
  functional_classes: Array<{
    year: number;
    functional_class_code: number | null;
    functional_class: string;
    fatal_crashes: number;
    fatalities: number;
  }>;
};

export const crashes = crashesJson as Crash[];
export const countyOptions = countiesJson as NonNullable<typeof countiesJson>;

export const roadVintages: Record<number, string> = {
  2020: "Final FARS",
  2021: "Final FARS",
  2022: "Final FARS",
  2023: "Final FARS",
  2024: "Annual Report File (preliminary)",
};
