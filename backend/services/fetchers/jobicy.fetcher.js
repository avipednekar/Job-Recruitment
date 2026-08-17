import axios from "axios";

/**
 * Fetch remote tech jobs from Jobicy public API.
 * 100% Free, NO API key required.
 */
export async function fetchJobicyJobs() {
  try {
    const response = await axios.get("https://jobicy.com/api/v2/remote-jobs?count=50&industry=engineering", {
      timeout: 10000,
      headers: {
        "User-Agent": "SmartRecruitmentPlatform/1.0 (Job Aggregator)",
      },
    });

    const items = response.data?.jobs || [];
    const jobs = [];

    for (const job of items) {
      jobs.push({
        external_id: `jobicy-${job.id}`,
        title: job.jobTitle || "Software Engineer",
        company: job.companyName || "Unknown Company",
        location: job.jobGeo || "Remote",
        description: job.jobDescription || job.jobExcerpt || "",
        salary_range: [job.annualSalaryMin, job.annualSalaryMax].filter(Boolean).length
          ? `$${job.annualSalaryMin} - $${job.annualSalaryMax} ${job.salaryCurrency || "USD"}`
          : "",
        employment_type: normalizeEmploymentType(job.jobType),
        remote: true,
        logo: job.companyLogo || "",
        apply_link: job.url || "",
        postedAt: job.pubDate ? new Date(job.pubDate) : new Date(),
        tags: Array.isArray(job.jobIndustry) ? job.jobIndustry : [job.jobIndustry].filter(Boolean),
        external_source: "Jobicy",
      });
    }

    return jobs;
  } catch (error) {
    console.error("[Jobicy Fetcher] Global error:", error.message);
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
