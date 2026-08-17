import Job from "../models/Job.js";
import Candidate from "../models/Candidate.js";
import {
  runJobIngestion,
  getIngestionStatus,
} from "../services/job-ingestion.service.js";
import {
  buildExternalJobQuery,
  getCandidateSkills,
  estimateCandidateYears,
  inferRecommendationRole,
  scoreExternalJobLocally,
} from "../utils/scoring.utils.js";

const normalizeText = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * GET /api/external-jobs
 * Instant search against MongoDB external jobs with candidate local matching.
 */
export const fetchExternalJobs = async (req, res) => {
  try {
    const {
      q,
      location: requestedLocation,
      remote,
      type,
      experience,
      salaryMin,
      page = 1,
      limit = 30,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 30));

    let candidate = null;
    let resolvedLocation = String(requestedLocation || "").trim();

    // 1. Identify candidate profile if user is a logged-in job seeker
    if (req.user?.id && req.user?.role === "job_seeker") {
      candidate = await Candidate.findOne({ user: req.user.id }).lean();
      if (!resolvedLocation && candidate) {
        resolvedLocation =
          candidate?.location?.trim() ||
          candidate?.personal_info?.location?.trim() ||
          "";
      }
    }

    // 2. Check if database has any external jobs. If empty, run quick on-demand ingestion.
    const initialCount = await Job.countDocuments({ source: "external", status: "active" });
    if (initialCount === 0) {
      console.log("[External Jobs Controller] Zero external jobs found in DB. Running immediate ingestion...");
      await runJobIngestion();
    }

    // 3. Build MongoDB query filter
    const filter = { source: "external", status: "active" };

    const queryStr = String(q || "").trim();
    if (queryStr) {
      const escaped = queryStr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [
        { title: regex },
        { company: regex },
        { skills: regex },
        { tags: regex },
        { description: regex },
      ];
    }

    // Job type filter
    if (type) {
      const typeList = String(type)
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      if (typeList.length) {
        filter.employment_type = { $in: typeList.map((t) => new RegExp(t, "i")) };
      }
    }

    // Experience filter
    if (experience) {
      const expList = String(experience)
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean);
      if (expList.length) {
        const expRegexes = expList.map((e) => new RegExp(e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
        filter.$and = filter.$and || [];
        filter.$and.push({
          $or: [
            { experience_level: { $in: expRegexes } },
            { description: { $in: expRegexes } },
            { title: { $in: expRegexes } },
          ],
        });
      }
    }

    // Salary filter
    const minSalaryNum = Number(salaryMin) || 0;
    if (minSalaryNum > 0) {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { salary_max: { $gte: minSalaryNum * 1000 } },
          { salary_min: { $gte: minSalaryNum * 1000 } },
          { salary_min: 0, salary_max: 0 }, // include unspecified salaries so they are not eliminated
        ],
      });
    }

    if (remote === "true" || remote === true) {
      filter.remote = true;
    } else if (resolvedLocation) {
      const normLoc = resolvedLocation.toLowerCase().trim();
      let locRegex;

      if (normLoc === "india" || normLoc.includes("india")) {
        locRegex = /india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|gurgaon|gurugram|noida|chennai|kolkata|ahmedabad|jaipur|kochi|chandigarh|remote\s*-\s*india|^remote$|worldwide|anywhere/i;
      } else if (normLoc.includes("bangalore") || normLoc.includes("bengaluru")) {
        locRegex = /bengaluru|bangalore|remote\s*-\s*india|^remote$|worldwide|anywhere/i;
      } else if (normLoc.includes("hyderabad")) {
        locRegex = /hyderabad|remote\s*-\s*india|^remote$|worldwide|anywhere/i;
      } else if (normLoc.includes("pune")) {
        locRegex = /pune|remote\s*-\s*india|^remote$|worldwide|anywhere/i;
      } else if (normLoc.includes("mumbai")) {
        locRegex = /mumbai|remote\s*-\s*india|^remote$|worldwide|anywhere/i;
      } else if (normLoc.includes("gurgaon") || normLoc.includes("gurugram") || normLoc.includes("delhi") || normLoc.includes("noida")) {
        locRegex = /delhi|gurgaon|gurugram|noida|delhi ncr|remote\s*-\s*india|^remote$|worldwide|anywhere/i;
      } else if (normLoc.includes("chennai")) {
        locRegex = /chennai|remote\s*-\s*india|^remote$|worldwide|anywhere/i;
      } else {
        const escaped = resolvedLocation.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        locRegex = new RegExp(`${escaped}|remote\\s*-\\s*india|^remote$|worldwide|anywhere`, "i");
      }

      filter.location = locRegex;
    } else {
      // Default: Always ensure only India and Remote India / Global jobs are returned
      filter.location = /india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|gurgaon|gurugram|noida|chennai|kolkata|ahmedabad|jaipur|kochi|chandigarh|remote/i;
    }





    // 4. Query jobs from database
    const jobs = await Job.find(filter)
      .sort({ postedAt: -1, createdAt: -1 })
      .lean();

    // 5. Score & Rank jobs if candidate exists
    const candidateSkills = candidate ? getCandidateSkills(candidate) : [];
    const candidateLocation = candidate?.location?.trim() || candidate?.personal_info?.location?.trim() || "";
    const candidateYears = candidate ? estimateCandidateYears(candidate) : 0;
    const inferredRole = candidate ? inferRecommendationRole(candidate, candidateSkills) : "";

    const sourceBreakdown = {};

    const formattedJobs = jobs.map((job, index) => {
      const source = job.external_source || "Public API";
      sourceBreakdown[source] = (sourceBreakdown[source] || 0) + 1;

      let localRanking = null;
      if (candidate) {
        localRanking = scoreExternalJobLocally(
          job,
          candidateSkills,
          candidateLocation,
          candidateYears,
          inferredRole
        );
      }

      const uniqueId = job._id?.toString() || job.external_id || `job-${Date.now()}-${index}`;
      const score = localRanking ? localRanking.score : null;

      return {
        _id: uniqueId,
        id: uniqueId,
        title: job.title,
        company: job.company,
        location: job.location || "Remote",
        logo: job.logo || "",
        employment_type: job.employment_type || "Full-time",
        remote: Boolean(job.remote),
        description: job.description,
        apply_link: job.apply_link || "",
        external_url: job.apply_link || "",
        source: job.external_source || "external",
        source_type: "external",
        listing_source: job.external_source || "external",
        postedAt: job.postedAt || job.createdAt,
        salary_range: job.salary_range || "",
        experience_range: job.experience_level || "",
        skills: job.skills && job.skills.length ? job.skills : (localRanking ? localRanking.inferredSkills : []),
        match_metrics: localRanking ? { overall_match_score: score } : null,
        local_match_score: score,
        match_quality: localRanking
          ? score >= 60
            ? "high"
            : score >= 35
            ? "medium"
            : score >= 12
            ? "low"
            : "stretch"
          : null,
      };
    });

    // Sort by match score if candidate profile exists
    if (candidate) {
      formattedJobs.sort((a, b) => (b.local_match_score || 0) - (a.local_match_score || 0));
    }

    // 6. Paginate
    const total = formattedJobs.length;
    const startIndex = (pageNum - 1) * limitNum;
    const paginatedJobs = formattedJobs.slice(startIndex, startIndex + limitNum);

    const meta = {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      query: queryStr,
      source_breakdown: sourceBreakdown,
      cached: true,
      database_backed: true,
    };

    return res.json({
      success: true,
      jobs: paginatedJobs,
      meta,
      cached: true,
    });
  } catch (error) {
    console.error("[External Jobs] Fetch error:", error.message);
    res.status(500).json({ error: "Failed to fetch external jobs", details: error.message });
  }
};

/**
 * POST /api/external-jobs/sync
 * Manually trigger full multi-API job ingestion.
 */
export const triggerExternalJobsSync = async (req, res) => {
  try {
    const result = await runJobIngestion({ force: true });
    return res.json({
      success: result.status === "success",
      result,
    });
  } catch (error) {
    console.error("[External Jobs Sync] Error:", error.message);
    return res.status(500).json({ error: "Failed to sync external jobs", details: error.message });
  }
};

/**
 * GET /api/external-jobs/sync-status
 * Check ingestion health and database statistics.
 */
export const getExternalJobsSyncStatus = async (req, res) => {
  try {
    const status = await getIngestionStatus();
    return res.json({
      success: true,
      status,
    });
  } catch (error) {
    console.error("[External Jobs Status] Error:", error.message);
    return res.status(500).json({ error: "Failed to get sync status", details: error.message });
  }
};
