import Job from "../models/Job.js";
import { fetchRemotiveJobs } from "./fetchers/remotive.fetcher.js";
import { fetchArbeitnowJobs } from "./fetchers/arbeitnow.fetcher.js";
import { fetchJobicyJobs } from "./fetchers/jobicy.fetcher.js";
import { fetchATSJobs } from "./fetchers/ats.fetcher.js";
import { fetchJSearchJobs } from "./fetchers/jsearch.fetcher.js";
import { isStrictlyIndiaJob } from "../utils/location.utils.js";
import { COMMON_TECH_SKILLS } from "../utils/constants.js";


// Helper used to clean locations
function normalizeLocationString(location = "") {
  const loc = String(location || "").trim();
  if (!loc || /^remote$/i.test(loc)) return "Remote - India";
  return loc;
}

// State
let isIngesting = false;
let lastSyncTimestamp = null;
let lastSyncStats = {
  totalFetched: 0,
  upsertedCount: 0,
  sourceBreakdown: {},
  durationMs: 0,
  error: null,
};
let syncTimer = null;

// Helpers
function cleanHtml(html = "") {
  if (!html) return "";
  return String(html)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*[\/]?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n/g, "\n\n")
    .trim();
}

function extractSkillsFromText(text = "", tags = []) {
  const normalizedText = ` ${text.toLowerCase()} `;
  const matched = new Set();

  if (Array.isArray(tags)) {
    tags.forEach((tag) => {
      const cleanTag = String(tag || "").trim();
      if (cleanTag && cleanTag.length < 30) {
        matched.add(cleanTag);
      }
    });
  }

  COMMON_TECH_SKILLS.forEach((skill) => {
    const pattern = new RegExp(`[\\s,./;()#+-]${skill.toLowerCase().replace(/[+]/g, "\\+")}[\\s,./;()#+-]`, "i");
    if (pattern.test(normalizedText)) {
      matched.add(skill);
    }
  });

  return Array.from(matched).slice(0, 15);
}

function extractSalaryNumbers(salaryRange = "") {
  if (!salaryRange) return { min: 0, max: 0 };
  const matches = salaryRange.match(/\d[\d,.]*/g);
  if (!matches) return { min: 0, max: 0 };

  const numbers = matches
    .map((m) => Number(m.replace(/,/g, "")))
    .filter((n) => !isNaN(n) && n > 0);

  if (numbers.length >= 2) {
    return { min: Math.min(...numbers), max: Math.max(...numbers) };
  }
  if (numbers.length === 1) {
    return { min: numbers[0], max: numbers[0] };
  }
  return { min: 0, max: 0 };
}

/**
 * Main Ingestion Pipeline:
 * Fetches from all available public APIs concurrently, cleans and normalizes,
 * then bulk upserts into MongoDB.
 */
export async function runJobIngestion({ force = false } = {}) {
  if (isIngesting) {
    console.log("[Job Ingestion] Ingestion already in progress, skipping.");
    return { status: "in_progress", lastSyncStats };
  }

  const startTime = Date.now();
  isIngesting = true;
  console.log("[Job Ingestion] 🚀 Starting multi-API job ingestion pipeline...");

  try {
    // 1. Fetch concurrently from all public providers
    const [remotiveResult, arbeitnowResult, jobicyResult, atsResult, jsearchResult] =
      await Promise.allSettled([
        fetchRemotiveJobs(),
        fetchArbeitnowJobs(2),
        fetchJobicyJobs(),
        fetchATSJobs(),
        fetchJSearchJobs("software engineer", "India"),
      ]);

    const remotiveJobs = remotiveResult.status === "fulfilled" ? remotiveResult.value : [];
    const arbeitnowJobs = arbeitnowResult.status === "fulfilled" ? arbeitnowResult.value : [];
    const jobicyJobs = jobicyResult.status === "fulfilled" ? jobicyResult.value : [];
    const atsJobs = atsResult.status === "fulfilled" ? atsResult.value : [];
    const jsearchJobs = jsearchResult.status === "fulfilled" ? jsearchResult.value : [];

    const rawJobs = [
      ...remotiveJobs,
      ...arbeitnowJobs,
      ...jobicyJobs,
      ...atsJobs,
      ...jsearchJobs,
    ];

    console.log(
      `[Job Ingestion] Fetched ${rawJobs.length} total raw jobs: ` +
      `Remotive=${remotiveJobs.length}, Arbeitnow=${arbeitnowJobs.length}, ` +
      `Jobicy=${jobicyJobs.length}, ATS=${atsJobs.length}, JSearch=${jsearchJobs.length}`
    );

    if (rawJobs.length === 0) {
      console.warn("[Job Ingestion] No jobs fetched from any provider.");
      isIngesting = false;
      return { status: "no_jobs", totalFetched: 0 };
    }

    // 2. Normalize, clean, and deduplicate strictly for India
    const sourceBreakdown = {};
    const dedupeMap = new Map();

    for (const job of rawJobs) {
      // STRICT FILTER: Only accept jobs in India or open to Indian candidates
      if (!isStrictlyIndiaJob(job.location)) {
        continue;
      }

      const cleanDesc = cleanHtml(job.description);
      const key = (
        job.external_id ||
        `${job.title || ""}-${job.company || ""}-${job.location || ""}`
      ).toLowerCase().replace(/[^a-z0-9]/g, "");

      if (dedupeMap.has(key)) continue;

      const skills = extractSkillsFromText(
        `${job.title} ${cleanDesc}`,
        job.tags || []
      );
      const salaryNums = extractSalaryNumbers(job.salary_range);

      const source = job.external_source || "Public API";
      sourceBreakdown[source] = (sourceBreakdown[source] || 0) + 1;

      const cleanLocation = normalizeLocationString(job.location);

      dedupeMap.set(key, {
        title: String(job.title || "Software Engineer").trim(),
        company: String(job.company || "Company").trim(),
        location: cleanLocation,
        description: cleanDesc || "No description provided.",
        salary_range: job.salary_range || "",
        salary_min: salaryNums.min,
        salary_max: salaryNums.max,
        employment_type: job.employment_type || "Full-time",
        remote: Boolean(job.remote || /remote/i.test(cleanLocation)),
        logo: job.logo || "",
        apply_link: job.apply_link || "",
        source: "external",
        external_source: source,
        external_id: job.external_id || key,
        postedAt: job.postedAt || new Date(),
        tags: job.tags || [],
        skills,
        status: "active",
      });
    }

    // Purge any foreign-only external jobs from previous syncs
    await Job.deleteMany({
      source: "external",
      location: {
        $regex: /germany|deutschland|berlin|hamburg|munich|frankfurt|france|paris|united states|usa\b|u\.s\.|uk\b|united kingdom|canada|toronto|vancouver|japan|tokyo|colombia|bogota|brazil|spain|madrid|australia|sydney|melbourne|singapore|netherlands|amsterdam|poland|italy|sweden|switzerland|austria|mexico|israel/i,
        $not: /india/i,
      },
    });


    const normalizedJobs = Array.from(dedupeMap.values());
    console.log(`[Job Ingestion] Normalized & deduplicated down to ${normalizedJobs.length} unique jobs.`);

    // 3. Bulk upsert into MongoDB
    const bulkOps = normalizedJobs.map((job) => ({
      updateOne: {
        filter: { external_id: job.external_id },
        update: { $set: job },
        upsert: true,
      },
    }));

    let upsertedCount = 0;
    if (bulkOps.length > 0) {
      const bulkResult = await Job.bulkWrite(bulkOps, { ordered: false });
      upsertedCount = (bulkResult.upsertedCount || 0) + (bulkResult.modifiedCount || 0);
      console.log(`[Job Ingestion] ✅ Successfully saved to MongoDB (Upserted/Modified: ${upsertedCount})`);
    }

    const durationMs = Date.now() - startTime;
    lastSyncTimestamp = new Date();
    lastSyncStats = {
      totalFetched: rawJobs.length,
      uniqueJobs: normalizedJobs.length,
      upsertedCount,
      sourceBreakdown,
      durationMs,
      error: null,
    };

    return {
      status: "success",
      ...lastSyncStats,
    };
  } catch (error) {
    console.error("[Job Ingestion] Pipeline error:", error);
    lastSyncStats.error = error.message;
    return { status: "error", error: error.message };
  } finally {
    isIngesting = false;
  }
}

/**
 * Check on startup: if MongoDB contains fewer than 15 active external jobs,
 * immediately trigger background ingestion.
 */
export async function runStartupIngestion() {
  try {
    const existingCount = await Job.countDocuments({ source: "external", status: "active" });
    console.log(`[Job Ingestion] Startup check: Found ${existingCount} active external jobs in DB.`);

    if (existingCount < 20) {
      console.log("[Job Ingestion] External jobs count low. Triggering immediate background ingestion...");
      // Run asynchronously without blocking server boot
      runJobIngestion().catch((err) =>
        console.error("[Job Ingestion] Startup background ingestion error:", err.message)
      );
    }
  } catch (err) {
    console.warn("[Job Ingestion] Startup check error:", err.message);
  }
}

/**
 * Start periodic background sync (every 12 hours).
 */
export function startScheduledIngestion(intervalHours = 12) {
  if (syncTimer) {
    clearInterval(syncTimer);
  }

  const intervalMs = intervalHours * 60 * 60 * 1000;
  console.log(`[Job Ingestion] Scheduled background sync configured every ${intervalHours} hours.`);

  syncTimer = setInterval(() => {
    console.log("[Job Ingestion] Scheduled background sync triggered...");
    runJobIngestion().catch((err) =>
      console.error("[Job Ingestion] Scheduled sync error:", err.message)
    );
  }, intervalMs);
}

/**
 * Status reporter for monitoring endpoints.
 */
export async function getIngestionStatus() {
  const totalInDb = await Job.countDocuments({ source: "external" });
  const activeInDb = await Job.countDocuments({ source: "external", status: "active" });
  
  // Aggregate breakdown by external_source
  const sourceAggregation = await Job.aggregate([
    { $match: { source: "external" } },
    { $group: { _id: "$external_source", count: { $sum: 1 } } },
  ]);

  const dbSources = {};
  sourceAggregation.forEach((item) => {
    dbSources[item._id || "Other"] = item.count;
  });

  return {
    isIngesting,
    lastSyncTimestamp,
    lastSyncStats,
    db: {
      totalExternalJobs: totalInDb,
      activeExternalJobs: activeInDb,
      sources: dbSources,
    },
  };
}
