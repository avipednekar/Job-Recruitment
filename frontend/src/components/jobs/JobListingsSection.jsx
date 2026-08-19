import { Search } from "lucide-react";
import Card from "../ui/Card";
import Button from "../ui/Button";
import JobCard from "./JobCard";
import { getJobKey } from "../../utils/job-utils";

function SectionHeader({ title, description, icon: Icon }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div className="flex items-start gap-3">
        {Icon ? (
          <div className="grid size-10 place-items-center rounded-xl bg-primary/10 mt-0.5">
            <Icon className="size-5 text-primary" />
          </div>
        ) : null}
        <div>
          <h2 className="font-display text-2xl text-text-primary">{title}</h2>
          {description ? <p className="mt-1 text-text-secondary">{description}</p> : null}
        </div>
      </div>
    </div>
  );
}

export default function JobListingsSection({
  jobs,
  loadingJobs,
  jobsError,
  onRetry,
  onResetFilters,
}) {
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <SectionHeader
          title="All Job Openings"
          description="Browse active openings from verified tech company boards and top platforms."
          icon={Search}
        />

        {/* Error State */}
        {jobsError ? (
          <Card className="p-8 text-center">
            <h3 className="font-display text-2xl text-text-primary">Jobs unavailable</h3>
            <p className="mt-2 text-text-secondary max-w-xl mx-auto">{jobsError}</p>
            {onRetry ? (
              <div className="mt-5 flex justify-center">
                <Button onClick={onRetry}>Try again</Button>
              </div>
            ) : null}
          </Card>
        ) : null}

        {/* Loading Skeletons */}
        {loadingJobs ? (
          <div className="grid xl:grid-cols-3 md:grid-cols-2 gap-5">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <Card key={`job-skeleton-${index}`} className="p-5 animate-pulse space-y-4">
                <div className="flex gap-3">
                  <div className="size-12 rounded-2xl bg-surface-2" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 rounded bg-surface-2 w-3/4" />
                    <div className="h-4 rounded bg-surface-2 w-1/2" />
                  </div>
                </div>
                <div className="h-3 rounded bg-surface-2 w-4/5" />
                <div className="h-3 rounded bg-surface-2 w-3/5" />
                <div className="flex gap-2">
                  <div className="h-7 rounded-full bg-surface-2 w-20" />
                  <div className="h-7 rounded-full bg-surface-2 w-16" />
                </div>
              </Card>
            ))}
          </div>
        ) : null}

        {/* Empty State */}
        {!loadingJobs && !jobs.length ? (
          <Card className="p-8 text-center">
            <h3 className="font-display text-2xl text-text-primary">No jobs found</h3>
            <p className="mt-2 text-text-secondary max-w-xl mx-auto">
              Try broader keywords or clear your location and work style filters.
            </p>
            {onResetFilters ? (
              <div className="mt-5 flex justify-center">
                <Button onClick={onResetFilters}>Reset filters</Button>
              </div>
            ) : null}
          </Card>
        ) : null}

        {/* Jobs Grid */}
        {jobs.length ? (
          <div className="grid xl:grid-cols-3 md:grid-cols-2 gap-5">
            {jobs.map((job, index) => (
              <JobCard
                key={getJobKey(job, index, "ext")}
                job={job}
                dimmed={job._softFiltered}
              />
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
