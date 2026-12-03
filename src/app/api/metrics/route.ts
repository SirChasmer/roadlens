import { NextRequest, NextResponse } from "next/server";
import { calculateRoadLensMetrics } from "@/lib/roadlens-metrics";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const data = calculateRoadLensMetrics({
    year: params.get("year") ?? "all",
    county: params.get("county") ?? "all",
    functionalClass: params.get("class") ?? "all",
  });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
