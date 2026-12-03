import functionalClassJson from "../../data/processed/fars/functional-class.json";
import { getExplorerData, type ExplorerCounty } from "@/lib/explorer-data";

const YEARS = [2020, 2021, 2022, 2023, 2024] as const;
const number = (value: number) => new Intl.NumberFormat("en-US").format(value);
const signed = (value: number) => `${value > 0 ? "+" : ""}${number(value)}`;

type ClassRow = (typeof functionalClassJson)[number];

const explorerData = getExplorerData();
const counties = explorerData.counties;
const annual = explorerData.years;
const classes = functionalClassJson as ClassRow[];
const annualByYear = new Map(annual.map((row) => [row.year, row]));

function yearFrom(question: string) {
  const match = question.match(/\b(2020|2021|2022|2023|2024)\b/);
  return match ? Number(match[1]) : null;
}

function namedCounties(question: string) {
  const normalized = question.toLowerCase();
  return counties.filter((county) => {
    const escaped = county.county_name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`).test(normalized);
  });
}

export function containsCountyName(text: string) {
  const normalized = text.toLowerCase();
  return counties.some((county) => new RegExp(`\\b${county.county_name.toLowerCase()}\\b`).test(normalized));
}

function countyForYear(county: ExplorerCounty, year: number) {
  return county.years.find((row) => row.year === year) ?? {
    year,
    fatal_crashes: 0,
    fatalities: 0,
    statewide_crash_share: 0,
    data_vintage: "",
  };
}

function yearlyRows(year?: number | null) {
  return annual.filter((row) => year == null || row.year === year);
}

function sourceLine(year?: number | null) {
  if (year === 2024) return "Source: Georgia records in NHTSA FARS 2020–2023 Final files and the 2024 Annual Report File (preliminary); county-year and yearly processed aggregates.";
  return "Source: Georgia records in NHTSA FARS 2020–2024; 2020–2023 Final files and the 2024 Annual Report File (preliminary); processed county-year, yearly, and roadway-class aggregates.";
}

type PreparedAnswer = {
  supported: boolean;
  topic: string;
  deterministicSummary: string;
  modelContext: string;
};

function prepared(topic: string, summary: string, context: unknown, supported = true): PreparedAnswer {
  return {
    supported,
    topic,
    deterministicSummary: summary,
    modelContext: JSON.stringify(context),
  };
}

/** Build all numbers from the existing processed aggregates. Gemini never performs arithmetic. */
export function prepareRoadLensAnswer(rawQuestion: string, previousQuestion?: string): PreparedAnswer {
  const question = rawQuestion.trim();
  const currentCounties = namedCounties(question);
  const looksLikeFollowUp = /^(?:and\b|also\b|what about\b|how about\b|why\b|how so\b|what does that mean\b|(?:can|could) you (?:also |please )?(?:include|show|add|compare)\b|please (?:include|show|add|compare)\b)/i.test(question);
  const hasExplicitSubject = currentCounties.length > 0 ||
    /\b(?:georgia|statewide|county|counties|roadway|functional|classification|dataset|fars|fatal crashes?|fatalities|exposure|limitations?|rates?)\b/i.test(question);
  const analysisQuestion = previousQuestion?.trim() && previousQuestion.length <= 1_000 && (looksLikeFollowUp || !hasExplicitSubject)
    ? `${previousQuestion.trim()}\n${question}`
    : question;
  const lower = analysisQuestion.toLowerCase();
  const year = yearFrom(analysisQuestion);
  const matchedCounties = namedCounties(analysisQuestion);

  if (/limitation|caveat|what (does|can.t|cannot)|dataset|data include|risk|rate|exposure/.test(lower) && !/which counties|compare/.test(lower)) {
    const summary = "RoadLens uses NHTSA FARS fatal-crash case records for Georgia. One record represents one fatal crash; the fatalities field counts people killed. It does not cover all crashes. County and roadway comparisons are observed counts, not crash rates or measures of individual risk. The dataset does not include compatible traffic exposure, vehicle miles traveled, population, or roadway-mileage denominators, and observational counts do not establish causes. 2024 uses the preliminary Annual Report File (ARF) and may be revised.";
    return prepared("dataset limitations", summary, {
      scope: "Georgia fatal-crash records only; 2020–2023 Final FARS; 2024 preliminary Annual Report File (ARF).",
      definitions: { fatal_crashes: "unique fatal crash cases", fatalities: "people killed in those cases" },
      missing_for_rates: ["compatible traffic exposure", "vehicle miles traveled", "population denominator", "roadway mileage denominator"],
      interpretation: "Observed counts do not establish causation or relative roadway risk.",
    });
  }

  if (matchedCounties.length >= 2) {
    const [first, second] = matchedCounties.slice(0, 2);
    const rows = YEARS.map((itemYear) => {
      const a = countyForYear(first, itemYear);
      const b = countyForYear(second, itemYear);
      return { year: itemYear, [first.county_name]: a.fatal_crashes, [`${first.county_name} fatalities`]: a.fatalities, [second.county_name]: b.fatal_crashes, [`${second.county_name} fatalities`]: b.fatalities };
    });
    const summary = `${first.county_name} vs. ${second.county_name} · fatal crashes by year (fatalities in parentheses):\n${rows.map((row) => `${row.year}${row.year === 2024 ? " (preliminary ARF)" : ""}: ${first.county_name} ${number(Number(row[first.county_name]))} (${number(Number(row[`${first.county_name} fatalities`]))}); ${second.county_name} ${number(Number(row[second.county_name]))} (${number(Number(row[`${second.county_name} fatalities`]))})`).join("\n")}\n${sourceLine()}`;
    return prepared("county comparison", summary, { counties: [first.county_name, second.county_name], measure: "fatal crashes and fatalities are distinct counts", rows });
  }

  if (matchedCounties.length === 1 && /share|percent|percentage|portion/.test(lower)) {
    const county = matchedCounties[0];
    const selectedYear = year ?? 2024;
    const row = countyForYear(county, selectedYear);
    const state = annualByYear.get(selectedYear);
    if (!state) return prepared("unsupported", "I could not find that year in the processed RoadLens data. Available years are 2020 through 2024.", {}, false);
    const share = row.statewide_crash_share * 100;
    const summary = `${county.county_name}, ${selectedYear}${selectedYear === 2024 ? " (preliminary ARF)" : ""}: ${number(row.fatal_crashes)} fatal crashes and ${number(row.fatalities)} fatalities. This is ${share.toFixed(2)}% of the ${number(state.fatal_crashes)} statewide fatal crashes in that year. The percentage is a share of observed cases, not a crash rate or risk measure.\n${sourceLine(selectedYear)}`;
    return prepared("county share", summary, { county: county.county_name, year: selectedYear, fatal_crashes: row.fatal_crashes, fatalities: row.fatalities, statewide_fatal_crashes: state.fatal_crashes, share_of_statewide_fatal_crashes_percent: share });
  }

  if (matchedCounties.length === 1 && /trend|change|compare|history|over the|year/.test(lower)) {
    const county = matchedCounties[0];
    const rows = YEARS.map((itemYear) => countyForYear(county, itemYear));
    const summary = `${county.county_name} County trend · fatal crashes and fatalities:\n${rows.map((row) => `${row.year}${row.year === 2024 ? " (preliminary ARF)" : ""}: ${number(row.fatal_crashes)} fatal crashes; ${number(row.fatalities)} fatalities`).join("\n")}\nChange in fatal crashes, 2020 to 2024: ${signed(rows[rows.length - 1].fatal_crashes - rows[0].fatal_crashes)}.\n${sourceLine()}`;
    return prepared("county trend", summary, { county: county.county_name, years: rows.map((row) => ({ year: row.year, fatal_crashes: row.fatal_crashes, fatalities: row.fatalities })), change_2020_to_2024_fatal_crashes: rows[rows.length - 1].fatal_crashes - rows[0].fatal_crashes });
  }

  if (/roadway|functional class|classification|freeway|arterial|collector|interstate/.test(lower)) {
    const selectedYear = year;
    const grouped = new Map<number | null, { functional_class: string; code: number | null; fatal_crashes: number; fatalities: number }>();
    for (const row of classes.filter((item) => selectedYear == null || item.year === selectedYear)) {
      const current = grouped.get(row.functional_class_code) ?? {
        functional_class: row.functional_class,
        code: row.functional_class_code,
        fatal_crashes: 0,
        fatalities: 0,
      };
      current.fatal_crashes += row.fatal_crashes;
      current.fatalities += row.fatalities;
      grouped.set(row.functional_class_code, current);
    }
    const ranked = [...grouped.values()].sort((a, b) => b.fatal_crashes - a.fatal_crashes || a.functional_class.localeCompare(b.functional_class));
    const period = selectedYear == null ? "2020–2024 (2024 preliminary ARF)" : `${selectedYear}${selectedYear === 2024 ? " (preliminary ARF)" : ""}`;
    const summary = `Roadway functional-classification counts · ${period}:\n${ranked.map((row) => `${row.functional_class}${row.code === null ? " (source code missing)" : ` (FARS code ${row.code})`}: ${number(row.fatal_crashes)} fatal crashes; ${number(row.fatalities)} fatalities`).join("\n")}\nThese are observed fatal-crash counts by the FARS roadway functional-class field, not rates.\n${sourceLine(selectedYear)}`;
    return prepared("roadway classification", summary, { period, classes: ranked });
  }

  if (/year.over.year|largest change|largest increase|largest decrease|increased|decreased|counties experienced|county changes/.test(lower)) {
    const changes = YEARS.slice(1).flatMap((toYear) => counties.map((county) => {
      const before = countyForYear(county, toYear - 1).fatal_crashes;
      const after = countyForYear(county, toYear).fatal_crashes;
      return { county: county.county_name, from_year: toYear - 1, to_year: toYear, previous_fatal_crashes: before, fatal_crashes: after, change: after - before };
    }));
    const increases = [...changes].filter((row) => row.change > 0).sort((a, b) => b.change - a.change || a.county.localeCompare(b.county)).slice(0, 5);
    const decreases = [...changes].filter((row) => row.change < 0).sort((a, b) => a.change - b.change || a.county.localeCompare(b.county)).slice(0, 5);
    const list = (rows: typeof increases) => rows.map((row) => `${row.county}, ${row.from_year}–${row.to_year}: ${number(row.previous_fatal_crashes)} to ${number(row.fatal_crashes)} fatal crashes (${signed(row.change)})${row.to_year === 2024 ? " · 2024 preliminary ARF" : ""}`).join("\n");
    const summary = `Largest increases by county-year comparison:\n${list(increases)}\n\nLargest decreases by county-year comparison:\n${list(decreases)}\nThese are raw count changes; comparisons ending in 2024 include preliminary ARF data.\n${sourceLine()}`;
    return prepared("year-over-year county changes", summary, { largest_increases: increases, largest_decreases: decreases });
  }

  if (/most|highest|top|rank|ranking/.test(lower) && /count(y|ies)|county/.test(lower)) {
    const selectedYear = year ?? 2024;
    const state = annualByYear.get(selectedYear);
    if (!state) return prepared("unsupported", "I could not find that year in the processed RoadLens data. Available years are 2020 through 2024.", {}, false);
    const ranked = counties.map((county) => ({ county: county.county_name, ...countyForYear(county, selectedYear) }))
      .sort((a, b) => b.fatal_crashes - a.fatal_crashes || a.county.localeCompare(b.county)).slice(0, 10);
    const summary = `Georgia counties with the most observed fatal crashes in ${selectedYear}${selectedYear === 2024 ? " (preliminary ARF)" : ""} · statewide total ${number(state.fatal_crashes)} fatal crashes and ${number(state.fatalities)} fatalities:\n${ranked.map((row, index) => `${index + 1}. ${row.county}: ${number(row.fatal_crashes)} fatal crashes; ${number(row.fatalities)} fatalities`).join("\n")}\nThese are raw counts, not crash rates or roadway-risk comparisons.\n${sourceLine(selectedYear)}`;
    return prepared("county ranking", summary, { year: selectedYear, statewide: { fatal_crashes: state.fatal_crashes, fatalities: state.fatalities }, top_counties: ranked });
  }

  if (/trend|changed|change|five.year|five years|statewide|across georgia|over the period|how many|total/.test(lower)) {
    const rows = yearlyRows(year);
    if (year != null && rows.length === 0) return prepared("unsupported", "I could not find that year in the processed RoadLens data. Available years are 2020 through 2024.", {}, false);
    const changes = rows.slice(1).map((row, index) => ({ from_year: rows[index].year, to_year: row.year, fatal_crash_change: row.fatal_crashes - rows[index].fatal_crashes, fatality_change: row.fatalities - rows[index].fatalities }));
    const summary = `Georgia statewide fatal-crash trend${year ? ` · ${year}` : " · 2020–2024"}:\n${rows.map((row) => `${row.year}${row.year === 2024 ? " (preliminary ARF)" : ""}: ${number(row.fatal_crashes)} fatal crashes; ${number(row.fatalities)} fatalities`).join("\n")}${changes.length ? `\nYear-to-year changes in fatal crashes: ${changes.map((item) => `${item.from_year}→${item.to_year} ${signed(item.fatal_crash_change)}`).join("; ")}` : ""}${rows.length > 1 ? `\nOverall change in fatal crashes, ${rows[0].year} to ${rows[rows.length - 1].year}: ${signed(rows[rows.length - 1].fatal_crashes - rows[0].fatal_crashes)}.` : ""}\n${sourceLine(year)}`;
    return prepared("statewide trend", summary, { years: rows.map((row) => ({ year: row.year, vintage: row.data_vintage, fatal_crashes: row.fatal_crashes, fatalities: row.fatalities })), year_over_year_changes: changes });
  }

  if (matchedCounties.length === 1) {
    const county = matchedCounties[0];
    const selectedYear = year ?? 2024;
    const row = countyForYear(county, selectedYear);
    return prepared("county totals", `${county.county_name} County, ${selectedYear}${selectedYear === 2024 ? " (preliminary ARF)" : ""}: ${number(row.fatal_crashes)} fatal crashes and ${number(row.fatalities)} fatalities. These are observed counts, not a rate or risk measure.\n${sourceLine(selectedYear)}`, { county: county.county_name, year: selectedYear, fatal_crashes: row.fatal_crashes, fatalities: row.fatalities });
  }

  return prepared("unsupported", "I can answer questions about Georgia fatal-crash counts and fatalities: county rankings by year, county comparisons and trends, statewide year-to-year changes, roadway functional classifications, or dataset limitations. Include a county name or year when it helps. 2024 is preliminary ARF data.", { supported_topics: ["county rankings", "county comparisons", "county trends", "statewide trends", "roadway functional classifications", "dataset limitations"], data_scope: "Georgia fatal crashes only; 2020–2023 Final FARS and 2024 preliminary ARF." }, false);
}
