import axios from "axios";

/**
 * Fetch tech & remote jobs from Arbeitnow public API.
 * 100% Free, NO API key required.
 */
export async function fetchArbeitnowJobs(pages = 2) {
  try {
    const jobs = [];

    for (let page = 1; page <= pages; page++) {
      try {
        const response = await axios.get(
          `https://www.arbeitnow.com/api/job-board-api?page=${page}`,
          {
            timeout: 10000,
            headers: {
              "User-Agent": "SmartRecruitmentPlatform/1.0 (Job Aggregator)",
            },
          },
        );

        const pageJobs = response.data?.data || [];
        for (const job of pageJobs) {
          jobs.push({
            external_id: `arbeitnow-${job.slug}`,
            title: job.title || "Software Developer",
            company: job.company_name || "Unknown Company",
            location: job.location || (job.remote ? "Remote" : "Global"),
            description: job.description || "",
            salary_range: "",
            employment_type: Array.isArray(job.job_types) && job.job_types.length
              ? normalizeEmploymentType(job.job_types[0])
              : "Full-time",
            remote: Boolean(job.remote),
            logo: "",
            apply_link: job.url || "",
            postedAt: job.created_at ? new Date(job.created_at * 1000) : new Date(),
            tags: Array.isArray(job.tags) ? job.tags : [],
            external_source: "Arbeitnow",
          });
        }
      } catch (err) {
        console.warn(`[Arbeitnow Fetcher] Failed page ${page}:`, err.message);
        break;
      }
    }

    return jobs;
  } catch (error) {
    console.error("[Arbeitnow Fetcher] Global error:", error.message);
    return [];
  }
}

function normalizeEmploymentType(type = "") {
  const t = String(type).toLowerCase();
  if (t.includes("part")) return "Part-time";
  if (t.includes("contract") || t.includes("freelance")) return "Contract";
  if (t.includes("intern")) return "Internship";
  return "Full-time";
}
