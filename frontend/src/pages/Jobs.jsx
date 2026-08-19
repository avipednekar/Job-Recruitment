import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Briefcase, Sparkles, UserCheck } from "lucide-react";
import Footer from "../components/Footer";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import { useAuth } from "../context/useAuth";
import {
  fetchExternalJobs,
  fetchRecommendationInsights,
  getJobRecommendations,
  getProfile,
} from "../services/api";
import RecommendedJobsSection from "../components/jobs/RecommendedJobsSection";
import JobFilters from "../components/jobs/JobFilters";
import JobListingsSection from "../components/jobs/JobListingsSection";

const getRecommendationKey = (job) =>
  [
    job?._id,
    job?.id,
    job?.apply_link,
    job?.external_url,
    job?.title,
    job?.company,
    job?.location,
  ]
    .filter(Boolean)
    .join("|")
    .toLowerCase();

export default function Jobs() {
  const navigate = useNavigate();
  const [urlParams, setUrlParams] = useSearchParams();
  const { user } = useAuth();

  // Active Tab State: 'explore' | 'recommended'
  const initialTab = urlParams.get("tab") === "recommended" ? "recommended" : "explore";
  const [activeTab, setActiveTab] = useState(initialTab);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [location, setLocation] = useState("");
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [selectedLevels, setSelectedLevels] = useState([]);
  const [salaryMin, setSalaryMin] = useState(0);
  const [remoteOnly, setRemoteOnly] = useState(false);

  // Job Listings State
  const [externalJobs, setExternalJobs] = useState([]);
  const [externalMeta, setExternalMeta] = useState(null);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [jobsError, setJobsError] = useState("");

  // Recommendations State
  const [recommendations, setRecommendations] = useState([]);
  const [externalRecommendations, setExternalRecommendations] = useState([]);
  const [profileCompleteness, setProfileCompleteness] = useState(null);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recError, setRecError] = useState("");
  const [lastRefresh, setLastRefresh] = useState(null);
  const [preferredLocationLoaded, setPreferredLocationLoaded] = useState(false);

  // AI Insights State
  const [insights, setInsights] = useState(null);
  const [loadingInsights, setLoadingInsights] = useState(false);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setUrlParams({ tab });
  };

  const searchParams = useMemo(() => {
    const params = {};
    if (searchTerm.trim()) params.q = searchTerm.trim();
    if (location.trim()) params.location = location.trim();
    if (selectedTypes.length) params.type = selectedTypes.join(",");
    if (selectedLevels.length) params.experience = selectedLevels.join(",");
    if (remoteOnly) params.remote = "true";
    if (salaryMin > 0) params.salaryMin = salaryMin;
    return params;
  }, [location, remoteOnly, salaryMin, searchTerm, selectedLevels, selectedTypes]);

  // Real-time client soft-filtering
  const applyFilters = useCallback(
    (jobs) => {
      return jobs.map((job) => {
        let matches = true;

        if (selectedTypes.length) {
          matches =
            matches &&
            selectedTypes.some((t) =>
              (job.employment_type || "Full-time")
                .toLowerCase()
                .includes(t.toLowerCase())
            );
        }

        if (remoteOnly) {
          matches = matches && Boolean(job.remote);
        }

        if (selectedLevels.length) {
          const text = `${job.experience_range || ""} ${job.title || ""} ${job.description || ""}`.toLowerCase();
          matches =
            matches &&
            selectedLevels.some((lvl) => {
              const l = lvl.toLowerCase();
              if (l.includes("entry") || l.includes("fresher")) {
                return (
                  text.includes("entry") ||
                  text.includes("fresher") ||
                  text.includes("junior") ||
                  text.includes("graduate") ||
                  text.includes("intern")
                );
              }
              if (l.includes("1-3") || l.includes("1 to 3")) {
                return (
                  text.includes("1-3") ||
                  text.includes("1 to 3") ||
                  text.includes("2+") ||
                  text.includes("1+") ||
                  text.includes("junior") ||
                  text.includes("associate")
                );
              }
              if (l.includes("3+") || l.includes("3 to 5")) {
                return (
                  text.includes("3+") ||
                  text.includes("3-5") ||
                  text.includes("4+") ||
                  text.includes("mid")
                );
              }
              if (l.includes("5+") || l.includes("lead") || l.includes("manager")) {
                return (
                  text.includes("5+") ||
                  text.includes("6+") ||
                  text.includes("7+") ||
                  text.includes("senior") ||
                  text.includes("lead") ||
                  text.includes("manager") ||
                  text.includes("principal")
                );
              }
              return text.includes(l);
            });
        }

        if (salaryMin > 0) {
          const salaryText = String(job.salary_range || "");
          const nums = salaryText.match(/\d[\d,.]*/g);
          if (nums && nums.length > 0) {
            const highestNum = Math.max(
              ...nums.map((n) => Number(n.replace(/,/g, "")))
            );
            if (highestNum > 0 && highestNum < salaryMin * 1000) {
              matches = false;
            }
          }
        }

        return { ...job, _softFiltered: !matches };
      });
    },
    [selectedTypes, remoteOnly, selectedLevels, salaryMin]
  );

  const loadJobs = useCallback(async () => {
    try {
      setLoadingJobs(true);
      setJobsError("");

      const externalRes = await fetchExternalJobs({
        q: searchParams.q || "",
        location: searchParams.location || "",
        remote: searchParams.remote || "",
        type: searchParams.type || "",
        experience: searchParams.experience || "",
        salaryMin: searchParams.salaryMin || "",
      });

      setExternalJobs(externalRes.data.jobs || []);
      setExternalMeta(externalRes.data.meta || null);
    } catch (error) {
      console.error("Failed to load jobs:", error);
      setExternalJobs([]);
      setExternalMeta(null);
      setJobsError("We couldn't load jobs right now. Please try again.");
    } finally {
      setLoadingJobs(false);
    }
  }, [searchParams]);

  const loadRecommendations = useCallback(async () => {
    if (user?.role !== "job_seeker") {
      setRecommendations([]);
      return;
    }

    try {
      setLoadingRecs(true);
      setRecError("");
      setInsights(null);
      const res = await getJobRecommendations();
      setRecommendations(res.data?.internal || []);
      setExternalRecommendations(res.data?.external || []);
      setProfileCompleteness(res.data?.profile_completeness || null);
      setLastRefresh(new Date());
    } catch (error) {
      console.error("Failed to load recommendations:", error);
      setRecommendations([]);
      setExternalRecommendations([]);
      setRecError(
        error.response?.data?.error ||
          "Recommendations are unavailable until your profile and AI service are ready."
      );
    } finally {
      setLoadingRecs(false);
    }
  }, [user?.role]);

  const loadInsights = async (recs) => {
    try {
      setLoadingInsights(true);
      const topJobs = recs.slice(0, 8).map((job) => ({
        title: job.title,
        company: job.company,
        match_score: job.match_metrics?.overall_match_score || 0,
        skills: Array.isArray(job.skills) ? job.skills.slice(0, 5) : [],
      }));

      const res = await fetchRecommendationInsights(topJobs);
      setInsights(res.data?.insights || null);
    } catch (error) {
      console.error("Failed to load insights:", error);
    } finally {
      setLoadingInsights(false);
    }
  };

  // Prefill candidate preferred location
  useEffect(() => {
    if (preferredLocationLoaded || user?.role !== "job_seeker") return;

    let cancelled = false;
    const loadPreferredLocation = async () => {
      try {
        const res = await getProfile();
        const preferredLocation =
          res.data?.profile?.personal_info?.location?.trim() || "";
        if (!cancelled && preferredLocation && !location.trim()) {
          setLocation(preferredLocation);
        }
      } catch (error) {
        console.error("Failed to prefill preferred location:", error);
      } finally {
        if (!cancelled) setPreferredLocationLoaded(true);
      }
    };

    loadPreferredLocation();
    return () => {
      cancelled = true;
    };
  }, [location, preferredLocationLoaded, user?.role]);

  // Debounced search trigger
  useEffect(() => {
    const timer = setTimeout(() => {
      loadJobs();
    }, 300);
    return () => clearTimeout(timer);
  }, [loadJobs]);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  const clearFilters = () => {
    setSearchTerm("");
    setLocation("");
    setSelectedTypes([]);
    setSelectedLevels([]);
    setSalaryMin(0);
    setRemoteOnly(false);
  };

  const filteredExternalJobs = useMemo(
    () => applyFilters(externalJobs),
    [applyFilters, externalJobs]
  );

  const uiRecommendations = useMemo(() => {
    const merged = [...recommendations, ...externalRecommendations];
    const seen = new Set();

    return merged
      .filter((job) => {
        const score = job.match_metrics?.overall_match_score || 0;
        if (score < 35) return false;
        const key = getRecommendationKey(job);
        if (!key) return true;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort(
        (a, b) =>
          (b.match_metrics?.overall_match_score || 0) -
          (a.match_metrics?.overall_match_score || 0)
      );
  }, [recommendations, externalRecommendations]);

  useEffect(() => {
    if (uiRecommendations.length > 0 && !insights && !loadingInsights) {
      const timer = setTimeout(() => {
        loadInsights(uiRecommendations);
      }, 1500);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uiRecommendations.length]);

  const visibleJobCount = filteredExternalJobs.filter((j) => !j._softFiltered).length;

  return (
    <div className="page-shell">
      <main>
        <section className="section-container py-8 sm:py-10 space-y-6">
          {/* ── Page Header with Segmented Tab Switcher ── */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-border">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl text-text-primary">
                Job Openings
              </h1>
              <p className="mt-1 text-sm text-text-secondary">
                Discover verified tech roles across top companies and Indian tech hubs.
              </p>
            </div>

            {/* Segmented Section Switcher */}
            <div className="inline-flex items-center p-1.5 rounded-2xl border border-border bg-white dark:bg-surface shadow-sm shrink-0">
              <button
                type="button"
                onClick={() => handleTabChange("explore")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === "explore"
                    ? "bg-primary text-white shadow-md shadow-primary/20"
                    : "text-text-secondary hover:text-text-primary hover:bg-surface-2"
                }`}
              >
                <Briefcase className="size-4" />
                Explore All Jobs
                {externalJobs.length > 0 ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      activeTab === "explore"
                        ? "bg-white/20 text-white"
                        : "bg-surface-2 text-text-secondary"
                    }`}
                  >
                    {externalJobs.length}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => handleTabChange("recommended")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === "recommended"
                    ? "bg-primary text-white shadow-md shadow-primary/20"
                    : "text-text-secondary hover:text-text-primary hover:bg-surface-2"
                }`}
              >
                <Sparkles className="size-4" />
                AI Recommended
                {uiRecommendations.length > 0 ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      activeTab === "recommended"
                        ? "bg-white/20 text-white"
                        : "bg-primary/10 text-primary"
                    }`}
                  >
                    {uiRecommendations.length}
                  </span>
                ) : null}
              </button>
            </div>
          </div>

          {/* ═════════════════════════════════════════════════════
              TAB 1: EXPLORE ALL JOBS (Top Filter Bar + Grid Below)
              ═════════════════════════════════════════════════════ */}
          {activeTab === "explore" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* 1. All Filters Placed Horizontally on TOP */}
              <JobFilters
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                location={location}
                setLocation={setLocation}
                onSearch={loadJobs}
                remoteOnly={remoteOnly}
                setRemoteOnly={setRemoteOnly}
                selectedTypes={selectedTypes}
                setSelectedTypes={setSelectedTypes}
                selectedLevels={selectedLevels}
                setSelectedLevels={setSelectedLevels}
                salaryMin={salaryMin}
                setSalaryMin={setSalaryMin}
                visibleCount={visibleJobCount}
                totalCount={filteredExternalJobs.length}
                onClearFilters={clearFilters}
              />

              {/* 2. Full-Width Job Listings Section Below */}
              <JobListingsSection
                jobs={filteredExternalJobs}
                loadingJobs={loadingJobs}
                jobsError={jobsError}
                onRetry={loadJobs}
                onResetFilters={clearFilters}
              />
            </div>
          )}

          {/* ═════════════════════════════════════════════════════
              TAB 2: AI RECOMMENDED JOBS (Dedicated View)
              ═════════════════════════════════════════════════════ */}
          {activeTab === "recommended" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {user?.role === "job_seeker" ? (
                <RecommendedJobsSection
                  recommendations={uiRecommendations}
                  loadingRecs={loadingRecs}
                  recError={recError}
                  profileCompleteness={profileCompleteness}
                  onRefresh={loadRecommendations}
                  insights={insights}
                  loadingInsights={loadingInsights}
                />
              ) : (
                <Card className="p-10 text-center max-w-2xl mx-auto space-y-4">
                  <div className="size-16 rounded-3xl bg-primary/10 grid place-items-center mx-auto">
                    <UserCheck className="size-8 text-primary" />
                  </div>
                  <h2 className="font-display text-3xl text-text-primary">
                    Unlock Personalized AI Job Matches
                  </h2>
                  <p className="text-text-secondary text-base leading-relaxed">
                    AI recommendations rank openings specifically based on your uploaded resume, verified skills, and experience preferences.
                  </p>
                  <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
                    <Link to="/login">
                      <Button>Sign in as Job Seeker</Button>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleTabChange("explore")}
                      className="px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-primary transition-colors"
                    >
                      Browse all jobs instead →
                    </button>
                  </div>
                </Card>
              )}
            </div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
