// Configures Tailwind CSS, the utility-based styling system used by RoadLens.
// Examples: defining which files Tailwind scans for class names,
// customizing colors, fonts, spacing, breakpoints, and other design settings.

import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: {} },
  plugins: [],
};
export default config;
