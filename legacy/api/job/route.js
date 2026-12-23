import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json(
      { success: false, message: "Job ID is required." },
      { status: 400 }
    );
  }

  try {
    const job = await getJob(id);
    return NextResponse.json({
      success: true,
      jobId: job.id,
      url: job.url,
      stage: job.current_stage,
      status: job.status,
      progress: job.progress,
      result: job.result
    }, { status: 200 });
  } catch (error) {
    // Job not found yet — this happens during the brief window between
    // job creation and the first DB write. Return a graceful Queued status
    // so the frontend polling loop continues without throwing an error.
    if (error.message && error.message.toLowerCase().includes("not found")) {
      // Check if the job is too old (e.g. server restarted or timed out)
      const parts = id.split("_");
      if (parts.length >= 2) {
        const timestamp = parseInt(parts[1], 10);
        if (!isNaN(timestamp)) {
          const ageMs = Date.now() - timestamp;
          // If it is older than 5 minutes (300,000ms), it means the server restarted or it timed out
          if (ageMs > 300000) {
            return NextResponse.json({
              success: true,
              jobId: id,
              stage: "Completed",
              status: "Failed",
              progress: 100,
              result: { error: "Ad generation timed out or the server restarted. Please try again." }
            }, { status: 200 });
          }
        }
      }

      return NextResponse.json({
        success: true,
        jobId: id,
        stage: "Initializing",
        status: "Queued",
        progress: 5,
        result: null
      }, { status: 200 });
    }
    return NextResponse.json(
      { success: false, message: error.message || "Failed to fetch job status" },
      { status: 500 }
    );
  }
}
