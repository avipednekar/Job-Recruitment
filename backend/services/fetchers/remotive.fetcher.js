import axios from "axios";

/**
 * Fetch remote tech jobs from Remotive public API.
 * 100% Free, NO API key required.
 */
export async function fetchRemotiveJobs() {
  try {
    const categories = ["software-dev", "data", "devops", "qa"];
    const jobs = [];

    for (const category of categories) {
      try {
        const response = await axios.get(
          `https://remotive.com/api/remote-jobs?category=${category}&limit=50`,
          {
            timeout: 10000,
            headers: {
              "User-Agent": "SmartRecruitmentPlatform/1.0 (Job Aggregator)",
            },
          },
        );

        const categoryJobs = response.data?.jobs || [];
        for (const job of categoryJobs) {
          jobs.push({
            external_id: `remotive-${job.id}`,
            title: job.title || "Software Engineer",
            company: job.company_name || "Unknown Company",
            location: job.candidate_required_location || "Remote",
            description: job.description || "",
            salary_range: job.salary || "",
            employment_type: normalizeEmploymentType(job.job_type),
            remote: true,
            logo: job.company_logo || "",
            apply_link: job.url || "",
            postedAt: job.publication_date ? new Date(job.publication_date) : new Date(),
            tags: Array.isArray(job.tags) ? job.tags : [],
            external_source: "Remotive",
          });
        }
      } catch (err) {
        console.warn(`[Remotive Fetcher] Failed category ${category}:`, err.message);
      }
    }

    return jobs;
  } catch (error) {
    console.error("[Remotive Fetcher] Global error:", error.message);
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
