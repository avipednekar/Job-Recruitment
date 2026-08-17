import axios from "axios";

// Leading tech companies with verified active public Greenhouse & Lever ATS boards
const GREENHOUSE_COMPANIES = [
  { slug: "airbnb", name: "Airbnb" },
  { slug: "figma", name: "Figma" },
  { slug: "stripe", name: "Stripe" },
  { slug: "discord", name: "Discord" },
  { slug: "cloudflare", name: "Cloudflare" },
  { slug: "datadog", name: "Datadog" },
  { slug: "gitlab", name: "GitLab" },
  { slug: "elastic", name: "Elastic" },
  { slug: "gusto", name: "Gusto" },
];

const LEVER_COMPANIES = [
  { slug: "spotify", name: "Spotify" },
  { slug: "udemy", name: "Udemy" },
  { slug: "palantir", name: "Palantir" },
];


/**
 * Fetch jobs from Greenhouse public ATS endpoints.
 * Pattern: https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true
 */
async function fetchGreenhouseCompanyJobs(company) {
  try {
    const url = `https://boards-api.greenhouse.io/v1/boards/${company.slug}/jobs?content=true`;
    const response = await axios.get(url, {
      timeout: 8000,
      headers: {
        "User-Agent": "SmartRecruitmentPlatform/1.0",
      },
    });

    const jobs = response.data?.jobs || [];
    return jobs.slice(0, 15).map((job) => ({
      external_id: `gh-${company.slug}-${job.id}`,
      title: job.title || "Software Engineer",
      company: company.name,
      location: job.location?.name || "Global",
      description: job.content || "",
      salary_range: "",
      employment_type: "Full-time",
      remote: Boolean(job.location?.name && /remote/i.test(job.location.name)),
      logo: "",
      apply_link: job.absolute_url || "",
      postedAt: job.updated_at ? new Date(job.updated_at) : new Date(),
      tags: [company.name, "ATS", "Greenhouse"],
      external_source: "Greenhouse",
    }));
  } catch (error) {
    console.warn(`[ATS Fetcher] Greenhouse ${company.name} failed:`, error.message);
    return [];
  }
}

/**
 * Fetch jobs from Lever public ATS endpoints.
 * Pattern: https://api.lever.co/v0/postings/{company}?mode=json
 */
async function fetchLeverCompanyJobs(company) {
  try {
    const url = `https://api.lever.co/v0/postings/${company.slug}?mode=json`;
    const response = await axios.get(url, {
      timeout: 8000,
      headers: {
        "User-Agent": "SmartRecruitmentPlatform/1.0",
      },
    });

    const jobs = Array.isArray(response.data) ? response.data : [];
    return jobs.slice(0, 15).map((job) => ({
      external_id: `lever-${company.slug}-${job.id}`,
      title: job.text || "Software Engineer",
      company: company.name,
      location: job.categories?.location || "Global",
      description: job.descriptionPlain || job.description || "",
      salary_range: job.salaryRange
        ? `${job.salaryRange.min} - ${job.salaryRange.max} ${job.salaryRange.currency || ""}`
        : "",
      employment_type: job.categories?.commitment || "Full-time",
      remote: Boolean(
        (job.categories?.location && /remote/i.test(job.categories.location)) ||
        (job.workplaceType && /remote/i.test(job.workplaceType))
      ),
      logo: "",
      apply_link: job.hostedUrl || job.applyUrl || "",
      postedAt: job.createdAt ? new Date(job.createdAt) : new Date(),
      tags: [
        company.name,
        job.categories?.team,
        job.categories?.department,
      ].filter(Boolean),
      external_source: "Lever",
    }));
  } catch (error) {
    console.warn(`[ATS Fetcher] Lever ${company.name} failed:`, error.message);
    return [];
  }
}

/**
 * Aggregates all direct ATS postings.
 */
export async function fetchATSJobs() {
  const greenhousePromises = GREENHOUSE_COMPANIES.map(fetchGreenhouseCompanyJobs);
  const leverPromises = LEVER_COMPANIES.map(fetchLeverCompanyJobs);

  const results = await Promise.allSettled([...greenhousePromises, ...leverPromises]);
  const allJobs = [];

  for (const res of results) {
    if (res.status === "fulfilled" && Array.isArray(res.value)) {
      allJobs.push(...res.value);
    }
  }

  return allJobs;
}
