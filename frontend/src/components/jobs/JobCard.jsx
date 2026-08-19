import { Link } from "react-router-dom";
import { ArrowRight, Briefcase, ExternalLink, Heart, MapPin } from "lucide-react";
import Card from "../ui/Card";
import Badge from "../ui/Badge";
import { useSavedJobs } from "../../context/SavedJobsContext";
import {
  getExternalApplyUrl,
  getJobDestination,
  getJobTimestamp,
  isExternalJob,
  MatchBadge,
  timeAgo,
} from "../../utils/job-utils";

export default function JobCard({ job, recommendation = false, dimmed = false }) {
  const external = isExternalJob(job);
  const destination = getJobDestination(job);
  const applyUrl = getExternalApplyUrl(job);
  const timestamp = timeAgo(getJobTimestamp(job));
  const aiScore = job?.match_metrics?.overall_match_score;
  const skills = Array.isArray(job?.skills) ? job.skills : [];
  const { isSaved, toggle } = useSavedJobs();

  // Only internal jobs with _id can be bookmarked
  const jobId = job?._id;
  const canSave = Boolean(jobId) && !external;
  const saved = canSave && isSaved(jobId);

  const handleToggleSave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (canSave) toggle(jobId);
  };

  const content = (
    <Card className={`p-5 h-full flex flex-col border-border hover:border-primary/30 hover:shadow-lg transition-all ${dimmed ? "opacity-40 hover:opacity-80" : ""}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {job.logo ? (
            external ? (
              <img
                src={job.logo}
                alt={job.company}
                className="size-12 rounded-2xl border border-border bg-white object-contain p-1.5"
              />
            ) : (
              <div
                className="grid size-12 place-items-center rounded-2xl text-white font-semibold shadow-sm"
                style={{ background: job.logoColor || "#2176FF" }}
              >
                {job.logo}
              </div>
            )
          ) : (
            <div className="grid size-12 place-items-center rounded-2xl bg-primary text-white font-semibold">
              {job.company?.charAt(0) || "J"}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap gap-2 mb-2">
              {recommendation ? <Badge tone="brand">Recommended</Badge> : null}
              {external ? <Badge tone="neutral">External</Badge> : null}
              {job.remote ? <Badge tone="success">Remote</Badge> : null}
              {job.match_quality === "stretch" ? <Badge tone="neutral">Stretch</Badge> : null}
            </div>
            <h3 className="font-semibold text-lg text-text-primary line-clamp-2">{job.title}</h3>
            <p className="text-text-secondary mt-1">{job.company}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {canSave ? (
            <button
              type="button"
              onClick={handleToggleSave}
              className="group grid size-9 place-items-center rounded-xl transition-all hover:bg-rose-50 dark:hover:bg-rose-500/10"
              aria-label={saved ? "Unsave job" : "Save job"}
            >
              <Heart
                className={`size-[18px] transition-all duration-200 ${
                  saved
                    ? "fill-rose-500 text-rose-500 scale-110"
                    : "text-text-tertiary group-hover:text-rose-400"
                }`}
              />
            </button>
          ) : null}
          {typeof aiScore === "number" && aiScore > 0 ? (
            <MatchBadge score={aiScore} />
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-sm text-text-secondary">
        <span className="inline-flex items-center gap-2">
          <MapPin className="size-4 text-primary" />
          {job.location || "Not specified"}
        </span>
        <span className="inline-flex items-center gap-2">
          <Briefcase className="size-4 text-primary" />
          {job.employment_type || "Full-time"}
        </span>
      </div>

      <p className="mt-4 text-sm text-text-secondary line-clamp-3">
        {(job.description || "No description available.")
           .replace(/(\*\*|__)(.*?)\1/g, "$2")
           .replace(/(\*|_)(.*?)\1/g, "$2")
           .replace(/#/g, "")}
      </p>

      {skills.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {skills.slice(0, 5).map((skill, index) => (
            <Badge key={`${skill}-${index}`} tone="neutral">
              {skill}
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="mt-auto pt-5 flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-text-tertiary">{timestamp}</span>
        {external ? (
          <a
            href={applyUrl || destination}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary-strong"
          >
            Open listing
            <ExternalLink className="size-4" />
          </a>
        ) : (
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
            View details
            <ArrowRight className="size-4" />
          </span>
        )}
      </div>
    </Card>
  );

  if (external) return content;

  return (
    <Link to={destination} className="block h-full">
      {content}
    </Link>
  );
}
