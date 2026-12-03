import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CountyExplorer from "@/components/CountyExplorer";
import { countyOptions } from "@/lib/data";
import { normalizeGeorgiaFips } from "@/lib/explorer-geo";

const validYears = new Set(["all", "2020", "2021", "2022", "2023", "2024"]);
const validClasses = new Set(["all", "1", "2", "3", "4", "5", "6", "7", "96", "98", "99"]);

function countyForPath(value: string) {
  try {
    const fips = normalizeGeorgiaFips(value);
    return countyOptions.find((county) => county.county_fips === fips) ?? null;
  } catch {
    return null;
  }
}

type PageProps = {
  params: Promise<{ fips: string }>;
  searchParams: Promise<{ year?: string; class?: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { fips } = await params;
  const county = countyForPath(fips);
  return {
    title: county ? `${county.county_name} County | RoadLens` : "County Explorer | RoadLens",
    description: county ? `Explore observed fatal-crash counts and trends for ${county.county_name} County, Georgia.` : "Explore Georgia county fatal-crash data.",
  };
}

export default async function CountyExplorerPage({ params, searchParams }: PageProps) {
  const [{ fips }, filters] = await Promise.all([params, searchParams]);
  const county = countyForPath(fips);
  if (!county) notFound();
  const initialYear = filters.year && validYears.has(filters.year) ? filters.year : "all";
  const initialClass = filters.class && validClasses.has(filters.class) ? filters.class : "all";
  return <CountyExplorer countyFips={county.county_fips} countyName={county.county_name} initialYear={initialYear} initialClass={initialClass} />;
}
