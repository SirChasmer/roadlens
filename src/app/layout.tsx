import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "RoadLens | Georgia Road Safety Intelligence",
  description: "Explore Georgia fatal-crash records from NHTSA FARS, 2020–2024.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
