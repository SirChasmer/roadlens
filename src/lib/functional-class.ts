export type FunctionalClassMetric = {
  year: number;
  functional_class_code: number | null;
  functional_class: string;
  fatal_crashes: number;
  fatalities: number;
};

export type FunctionalClassSummary = {
  code: number | null;
  name: string;
  fatal_crashes: number;
  fatalities: number;
};

/** Combine the existing per-year API rows by roadway-classification code. */
export function summarizeFunctionalClasses(rows: FunctionalClassMetric[]): FunctionalClassSummary[] {
  const grouped = new Map<number | null, FunctionalClassSummary>();
  for (const row of rows) {
    const current = grouped.get(row.functional_class_code) ?? {
      code: row.functional_class_code,
      name: row.functional_class,
      fatal_crashes: 0,
      fatalities: 0,
    };
    current.fatal_crashes += row.fatal_crashes;
    current.fatalities += row.fatalities;
    grouped.set(row.functional_class_code, current);
  }
  return [...grouped.values()].sort((a, b) => b.fatal_crashes - a.fatal_crashes || a.name.localeCompare(b.name));
}
