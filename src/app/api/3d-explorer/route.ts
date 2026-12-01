import { NextResponse } from "next/server";
import { getExplorerData } from "@/lib/explorer-data";

export function GET() {
  return NextResponse.json(getExplorerData(), {
    headers: { "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" },
  });
}
