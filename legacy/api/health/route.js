import { NextResponse } from "next/server";
import { findCachedJobForUrl } from "@/lib/db";

export async function GET() {
  try {
    // Warm up the database cache on startup/health check to optimize first-use performance
    await findCachedJobForUrl("http://health-check.warmup", 6);
    return NextResponse.json({ status: "ok", database: "ready" }, { status: 200 });
  } catch (error) {
    console.error("Health check database warming warning:", error.message);
    return NextResponse.json({ status: "ok", database: "degraded" }, { status: 200 });
  }
}
