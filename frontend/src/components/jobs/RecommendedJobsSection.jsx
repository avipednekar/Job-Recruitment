import { Link } from "react-router-dom";
import { LoaderCircle, RefreshCcw, Sparkles } from "lucide-react";
import Card from "../ui/Card";
import Button from "../ui/Button";
import JobCard from "./JobCard";
import InsightsPanel from "./InsightsPanel";
import ProfileIncompleteCTA from "./ProfileIncompleteCTA";
import { getJobKey } from "../../utils/job-utils";

function SectionHeader({ title, description, action, icon: Icon }) {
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
      {action}
    </div>
  );
}

export default function RecommendedJobsSection({
  recommendations,
  loadingRecs,
  recError,
  profileCompleteness,
  onRefresh,
  insights,
  loadingInsights,
}) {
  return (
    <Card className="p-6 sm:p-8">
      <SectionHeader
        title="Your AI-Matched Jobs"
        description="Personalized recommendations based on your resume skills, experience, and role fit."
        icon={Sparkles}
        action={
          <Button
            variant="secondary"
            onClick={onRefresh}
            isLoading={loadingRecs}
            className="justify-center"
          >
            <RefreshCcw className="size-4" />
            Refresh matches
          </Button>
        }
      />

      {/* Profile Completeness CTA */}
      {profileCompleteness ? (
        <div className="mt-6">
          <ProfileIncompleteCTA completeness={profileCompleteness} />
        </div>
      ) : null}

      {/* Error state */}
      {recError ? (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {recError}
        </div>
      ) : null}

      {/* Loading state */}
      {loadingRecs ? (
        <div className="mt-6 flex items-center gap-3 text-text-secondary">
          <LoaderCircle className="size-5 animate-spin text-primary" />
          <span>Updating your job recommendations...</span>
        </div>
      ) : null}

      {/* Empty state */}
      {!loadingRecs && !recError && !recommendations.length ? (
        <div className="mt-6">
          <Card className="p-8 text-center">
            <h3 className="font-display text-2xl text-text-primary">No recommendations yet</h3>
            <p className="mt-2 text-text-secondary max-w-xl mx-auto">
              Complete your profile and upload your resume to unlock tailored AI-ranked recommendations.
            </p>
            <div className="mt-5 flex justify-center">
              <Link to="/setup-profile">
                <Button>Complete profile</Button>
              </Link>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Recommended Jobs Grid */}
      {recommendations.length ? (
        <div className="mt-6 space-y-4">
          <div className="grid xl:grid-cols-3 md:grid-cols-2 gap-5">
            {recommendations.slice(0, 9).map((job, index) => (
              <JobCard
                key={getJobKey(job, index, "rec")}
                job={job}
                recommendation
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* Gemini AI Insights Panel */}
      <InsightsPanel insights={insights} loading={loadingInsights} />
    </Card>
  );
}
