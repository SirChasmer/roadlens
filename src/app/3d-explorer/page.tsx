import type { Metadata } from "next";
import ThreeDExplorer from "@/components/ThreeDExplorer";

export const metadata: Metadata = {
  title: "3D Explorer | RoadLens",
  description: "Explore Georgia fatal-crash counts by county and year in a local 3D map.",
};

export default function ThreeDExplorerPage() {
  return <ThreeDExplorer />;
}
