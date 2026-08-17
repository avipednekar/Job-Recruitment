import axios from "axios";

/**
 * Fetch jobs from JSearch RapidAPI if RAPIDAPI_KEY is configured.
 */
export async function fetchJSearchJobs(query = "software engineer", location = "India") {
  if (!process.env.RAPIDAPI_KEY) {
    return [];
  }

  try {
    const fullQuery = `${query} in ${location}`;
    const response = await axios.get("https://jsearch.p.rapidapi.com/search", {
      params: { query: fullQuery, num_pages: 1, page: 1 },
      headers: {
        "x-rapidapi-key": process.env.RAPIDAPI_KEY,
        "x-rapidapi-host": "jsearch.p.rapidapi.com",
      },
      timeout: 10000,
    });

    const rawJobs = response.data?.data || [];
    return rawJobs.map((job) => ({
      external_id: `jsearch-${job.job_id}`,
      title: job.job_title || "Software Engineer",
      company: job.employer_name || "Unknown Company",
      location: [job.job_city, job.job_state, job.job_country].filter(Boolean).join(", ") || location,
      description: job.job_description || "",
      salary_range: [job.job_min_salary, job.job_max_salary].filter(Boolean).length
        ? `${job.job_salary_currency || "INR"} ${job.job_min_salary} - ${job.job_max_salary}`
        : "",
      employment_type: job.job_employment_type?.replace(/_/g, " ") || "Full-time",
      remote: Boolean(job.job_is_remote),
      logo: job.employer_logo || "",
      apply_link: job.job_apply_link || "",
      postedAt: job.job_posted_at_datetime_utc ? new Date(job.job_posted_at_datetime_utc) : new Date(),
      tags: [job.job_employment_type, job.job_city].filter(Boolean),
      external_source: "JSearch",
    }));
  } catch (error) {
    if (error.response?.status === 429) {
      console.warn("[JSearch Fetcher] RapidAPI rate limit (429) hit, skipping.");
    } else {
      console.warn("[JSearch Fetcher] Error:", error.message);
    }
    return [];
  }
}
