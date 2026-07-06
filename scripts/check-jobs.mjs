import fs from "fs/promises";
import path from "path";

async function main() {
  const dbPath = path.join(process.cwd(), "lib", "mockDb.json");
  try {
    const data = await fs.readFile(dbPath, "utf8");
    const db = JSON.parse(data);
    const jobs = Object.values(db);
    console.log(`Total jobs: ${jobs.length}`);
    
    // Sort by created_at descending
    jobs.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    
    for (const job of jobs.slice(0, 10)) {
      console.log(`- Job ID: ${job.id}`);
      console.log(`  URL: ${job.url}`);
      console.log(`  Status: ${job.status}`);
      console.log(`  Stage: ${job.current_stage || job.stage}`);
      console.log(`  Progress: ${job.progress}%`);
      console.log(`  Created At: ${job.created_at}`);
      if (job.result && job.result.error) {
        console.log(`  Error: ${job.result.error}`);
      }
      console.log("-----------------------------------------");
    }
  } catch (err) {
    console.error("Error reading database:", err.message);
  }
}

main();
