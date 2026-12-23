import { createClient } from "@supabase/supabase-js";
import fs from "fs/promises";
import path from "path";

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let supabase = null;
if (supabaseUrl && supabaseAnonKey) {
  try {
    supabase = createClient(supabaseUrl, supabaseAnonKey);
    console.log("Supabase database client initialized successfully.");
  } catch (error) {
    console.error("Failed to initialize Supabase client:", error.message);
  }
} else {
  console.log("No Supabase credentials found. Falling back to local file-based database (mockDb.json).");
}

const MOCK_DB_PATH = path.join(process.cwd(), "lib", "mockDb.json");
let mockDbCache = null;

// Helper to ensure mock database exists and read it
async function readMockDb() {
  if (mockDbCache) {
    return mockDbCache;
  }
  try {
    const data = await fs.readFile(MOCK_DB_PATH, "utf8");
    mockDbCache = JSON.parse(data);
    return mockDbCache;
  } catch (error) {
    // If file doesn't exist, return empty object
    mockDbCache = {};
    return mockDbCache;
  }
}

// Helper to write mock database
async function writeMockDb(data) {
  mockDbCache = data;
  try {
    // Ensure parent directory exists
    await fs.mkdir(path.dirname(MOCK_DB_PATH), { recursive: true });
    await fs.writeFile(MOCK_DB_PATH, JSON.stringify(data, null, 2), "utf8");
  } catch (error) {
    console.error("Failed to write to local mock database:", error.message);
  }
}

/**
 * Creates a new pipeline job.
 * 
 * @param {Object} params Parameters
 * @param {string} params.url Normalised website URL
 * @returns {Promise<Object>} The created job details
 */
export async function createJob({ url }) {
  const jobId = `job_${Date.now()}_${Math.floor(Math.random() * 9000) + 1000}`;
  const now = new Date().toISOString();
  
  const newJob = {
    id: jobId,
    url,
    status: "Queued",
    current_stage: "URL Validation",
    progress: 10,
    result: null,
    created_at: now
  };

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("jobs")
        .insert([newJob])
        .select();

      if (error) {
        console.error("Supabase insert error, falling back to mock DB:", error.message);
        return await fallbackCreateJob(newJob);
      }
      return data[0];
    } catch (err) {
      console.error("Supabase exception, falling back to mock DB:", err.message);
      return await fallbackCreateJob(newJob);
    }
  } else {
    return await fallbackCreateJob(newJob);
  }
}

// Helper to delete assets associated with a job
async function deleteJobAssets(jobId) {
  const jobAssetsDir = path.join(process.cwd(), "public", "assets", jobId);
  try {
    await fs.rm(jobAssetsDir, { recursive: true, force: true });
    console.log(`Successfully cleaned up assets for pruned job ${jobId}`);
  } catch (err) {
    console.error(`Failed to delete assets for pruned job ${jobId}:`, err.message);
  }
}

async function fallbackCreateJob(job) {
  const db = await readMockDb();
  db[job.id] = job;
  
  // Prune mock DB to keep only the most recent 50 jobs
  const jobList = Object.values(db);
  if (jobList.length > 50) {
    // Sort jobs by created_at descending (newest first)
    jobList.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

    const keepJobs = jobList.slice(0, 50);
    const deleteJobs = jobList.slice(50);

    const prunedDb = {};
    keepJobs.forEach(j => {
      prunedDb[j.id] = j;
    });

    await writeMockDb(prunedDb);

    // Asynchronously delete assets for pruned jobs
    for (const j of deleteJobs) {
      deleteJobAssets(j.id);
    }
  } else {
    await writeMockDb(db);
  }
  
  return job;
}

/**
 * Updates an existing pipeline job status/stage.
 * 
 * @param {string} jobId Unique Job identifier
 * @param {Object} updates Fields to update
 * @returns {Promise<Object>} The updated job details
 */
export async function updateJob(jobId, updates) {
  const dbUpdates = {};
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.stage !== undefined) dbUpdates.current_stage = updates.stage;
  if (updates.current_stage !== undefined) dbUpdates.current_stage = updates.current_stage;
  if (updates.progress !== undefined) dbUpdates.progress = updates.progress;
  if (updates.result !== undefined) dbUpdates.result = updates.result;

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("jobs")
        .update(dbUpdates)
        .eq("id", jobId)
        .select();

      if (error) {
        console.error("Supabase update error, falling back to mock DB:", error.message);
        return await fallbackUpdateJob(jobId, dbUpdates);
      }
      return data[0];
    } catch (err) {
      console.error("Supabase update exception, falling back to mock DB:", err.message);
      return await fallbackUpdateJob(jobId, dbUpdates);
    }
  } else {
    return await fallbackUpdateJob(jobId, dbUpdates);
  }
}

async function fallbackUpdateJob(jobId, dbUpdates) {
  const db = await readMockDb();
  if (!db[jobId]) {
    throw new Error(`Job ${jobId} not found in database.`);
  }
  db[jobId] = {
    ...db[jobId],
    ...dbUpdates
  };
  await writeMockDb(db);
  return db[jobId];
}

/**
 * Gets details of a pipeline job.
 * 
 * @param {string} jobId Unique Job identifier
 * @returns {Promise<Object>} Job details
 */
export async function getJob(jobId) {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("jobs")
        .select("*")
        .eq("id", jobId)
        .single();

      if (error) {
        console.error("Supabase fetch error, falling back to mock DB:", error.message);
        return await fallbackGetJob(jobId);
      }
      return data;
    } catch (err) {
      console.error("Supabase fetch exception, falling back to mock DB:", err.message);
      return await fallbackGetJob(jobId);
    }
  } else {
    return await fallbackGetJob(jobId);
  }
}

async function fallbackGetJob(jobId) {
  const db = await readMockDb();
  const job = db[jobId];
  if (!job) {
    throw new Error(`Job ${jobId} not found in database.`);
  }
  return job;
}

/**
 * Looks for an existing completed job for a given URL to support caching.
 * 
 * @param {string} url Normalised website URL
 * @returns {Promise<Object|null>} The completed job details, or null if none
 */
export async function findCachedJobForUrl(url, frameCount) {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("jobs")
        .select("*")
        .eq("url", url)
        .eq("status", "Completed")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Supabase cache query error, falling back to mock DB:", error.message);
        return await fallbackFindCachedJob(url, frameCount);
      }
      
      if (frameCount) {
        const matched = data.find(job => job.result?.brandJson?.adScript?.scenes?.length === frameCount);
        return matched || null;
      }
      return data[0] || null;
    } catch (err) {
      console.error("Supabase cache query exception, falling back to mock DB:", err.message);
      return await fallbackFindCachedJob(url, frameCount);
    }
  } else {
    return await fallbackFindCachedJob(url, frameCount);
  }
}

async function fallbackFindCachedJob(url, frameCount) {
  const db = await readMockDb();
  const completedJobs = Object.values(db).filter(
    job => {
      if (job.url !== url || job.status !== "Completed") return false;
      if (frameCount) {
        const scenesCount = job.result?.brandJson?.adScript?.scenes?.length;
        if (scenesCount !== frameCount) return false;
      }
      return true;
    }
  );
  if (completedJobs.length === 0) return null;
  // Return the most recent one
  completedJobs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return completedJobs[0] || null;
}

