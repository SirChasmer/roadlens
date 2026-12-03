import type { Metadata } from "next";
import AiOverview from "@/components/AiOverview";

export const metadata: Metadata = {
  title: "AI Overview | RoadLens",
  description: "Ask questions about Georgia fatal-crash counts using grounded RoadLens data.",
};

export default function AiOverviewPage() {
  return <AiOverview />;
}
