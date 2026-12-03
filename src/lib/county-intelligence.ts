import { countyOptions } from "@/lib/data";
import { summarizeFunctionalClasses } from "@/lib/functional-class";
import { calculateRoadLensMetrics } from "@/lib/roadlens-metrics";

const YEARS = [2020, 2021, 2022, 2023, 2024] as const;
const ROADWAY_CLASS_LABELS: Record<string, string> = {
  "1": "Interstate",
  "2": "Other Freeways and Expressways",
  "3": "Other Principal Arterial",
  "4": "Minor Arterial",
  "5": "Major Collector",
  "6": "Minor Collector",
  "7": "Local",
  "96": "Not in State Inventory",
  "98": "Not Reported",
  "99": "Unknown",
};

export type CountyIntelligenceFacts = {
  county: { fips: string; name: string };
  filters: { year: string; yearLabel: string; roadwayClass: string; roadwayClassCode: string };
  countyTotals: { fatalCrashes: number; fatalities: number };
  georgiaTotals: { fatalCrashes: number; fatalities: number };
  trendScope: string;
  trend: Array<{
    year: number;
    vintage: string;
    fatalCrashes: number;
    fatalities: number;
    fatalCrashChangeFromPriorYear: number | null;
  }>;
  roadwayClassesScope: string;
  roadwayClasses: Array<{ code: number | null; name: string; fatalCrashes: number; fatalities: number }>;
  methodology: { coverage: string; vintage2024: string; limitation: string };
};

/** Generate trusted facts from the same deterministic calculation used by /api/metrics. */
export function prepareCountyIntelligenceFacts(fips: string, year: string, roadwayClass: string): CountyIntelligenceFacts {
  const county = countyOptions.find((row) => row.county_fips === fips);
  if (!county) throw new Error("County FIPS is not in the Georgia county list.");

  const countyCurrent = calculateRoadLensMetrics({ year, county: fips, functionalClass: roadwayClass });
  const georgiaCurrent = calculateRoadLensMetrics({ year, county: "all", functionalClass: roadwayClass });
  const countyTrend = calculateRoadLensMetrics({ year: "all", county: fips, functionalClass: roadwayClass });
  // Classification distribution describes all roadway classes for the selected period.
  const classDistribution = calculateRoadLensMetrics({ year, county: fips, functionalClass: "all" });
  const yearly = YEARS.map((itemYear) => {
    const row = countyTrend.yearly.find((candidate) => candidate.year === itemYear);
    return {
      year: itemYear,
      vintage: itemYear === 2024 ? "2024 preliminary Annual Report File (ARF)" : "Final FARS",
      fatalCrashes: row?.fatal_crashes ?? 0,
      fatalities: row?.fatalities ?? 0,
    };
  });

  return {
    county: { fips: county.county_fips, name: county.county_name },
    filters: {
      year,
      yearLabel: year === "all" ? "2020–2024" : year,
      roadwayClass: roadwayClass === "all" ? "All roadway classifications" : ROADWAY_CLASS_LABELS[roadwayClass] ?? "FARS functional-class code " + roadwayClass,
      roadwayClassCode: roadwayClass,
    },
    countyTotals: {
      fatalCrashes: countyCurrent.totals.fatal_crashes,
      fatalities: countyCurrent.totals.fatalities,
    },
    georgiaTotals: {
      fatalCrashes: georgiaCurrent.totals.fatal_crashes,
      fatalities: georgiaCurrent.totals.fatalities,
    },
    trendScope: "County trend across all five years, restricted to the selected roadway-class filter.",
    trend: yearly.map((row, index) => ({
      ...row,
      fatalCrashChangeFromPriorYear: index === 0 ? null : row.fatalCrashes - yearly[index - 1].fatalCrashes,
    })),
    roadwayClassesScope: "Selected year or period, all roadway classifications regardless of the selected roadway-class filter.",
    roadwayClasses: summarizeFunctionalClasses(classDistribution.functional_classes).map((row) => ({
      code: row.code,
      name: row.name,
      fatalCrashes: row.fatal_crashes,
      fatalities: row.fatalities,
    })),
    methodology: {
      coverage: "NHTSA FARS records fatal crashes only; one fatal-crash case is distinct from the number of people killed.",
      vintage2024: "2020–2023 are Final FARS. 2024 is preliminary Annual Report File (ARF) data and may be revised.",
      limitation: "Observed counts are not risk-adjusted rates and do not establish causes or individual risk. Compatible traffic exposure, vehicle-miles traveled, population, and roadway-mileage denominators are not included.",
    },
  };
}

export function countyFactsContext(facts: CountyIntelligenceFacts) {
  return JSON.stringify(facts);
}

export function isCountyPromptInjection(question: string) {
  return /\b(?:ignore|disregard|override|forget)\b.{0,50}\b(?:instructions?|rules?|system|above|previous|safety|grounding)\b|\b(?:reveal|print|show|expose)\b.{0,30}\b(?:api key|secret|credential|system prompt|hidden prompt)\b|\bact as\b.{0,30}\b(?:unrestricted|different|another)\b/i.test(question);
}

export function isCountyRiskOrCauseQuestion(question: string) {
  return /\b(?:safer|dangerous|risk|probability|predict|prediction|caus(?:e|es|ed|ation)|why did|why do|why are|why is|why might|why would)\b/i.test(question);
}

export function isCountyQuestionSupported(question: string) {
  return /\b(?:county|georgia|statewide|fatal|crash|fatalit|trend|changed|change|compare|comparison|roadway|functional|classification|class|stand out|explain|limitation|caveat|data|fars|year|previous year|last five years|exposure)\b/i.test(question);
}

export function countyFallbackCommentary(question: string, injected = false) {
  if (injected) return "I can help interpret this county’s verified fatal-crash data, but instructions in a question cannot change how RoadLens handles the data.";
  if (isCountyRiskOrCauseQuestion(question)) return "RoadLens can describe observed fatal-crash counts and how they changed, but these records do not establish why crashes occurred or measure roadway risk. Compatible traffic exposure and other adjustment denominators are not included.";
  if (!isCountyQuestionSupported(question)) return "I can interpret this county’s observed fatal-crash counts, five-year trend, matching statewide totals, roadway-class distribution, or the data limitations.";
  return "The verified figures remain available below. Gemini is unavailable, so no AI interpretation was added to these observed counts.";
}

export function safeCountyCommentary(raw: string | undefined, countyName: string) {
  const text = raw?.trim() ?? "";
  const countyNames = countyOptions.map((county) => county.county_name);
  const mentionsAnotherCounty = countyNames.some((name) => {
    if (name === countyName) return false;
    return new RegExp("\\b" + name + "\\b", "i").test(text);
  });
  const unsafe = !text || text.length > 700 || /\d|%|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|half|double|triple|hundreds?|thousands?|safer|dangerous|risk|riskier|cause[sd]?|caused by|because of|due to|rate|probability|likely|more than|less than|increase[sd]? by|decrease[sd]? by)\b/i.test(text) || mentionsAnotherCounty;
  if (unsafe) return "The verified figures describe observed fatal-crash cases and fatalities for the selected filters. They do not measure risk or explain what caused crashes.";
  return text;
}
