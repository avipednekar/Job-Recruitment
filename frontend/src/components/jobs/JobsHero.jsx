import { MapPin, Search, Sparkles } from "lucide-react";
import Card from "../ui/Card";
import Button from "../ui/Button";

const formatSourceBreakdown = (sourceBreakdown = {}) =>
  Object.entries(sourceBreakdown)
    .filter(([, count]) => Number(count) > 0)
    .map(([source, count]) => `${source}: ${count}`)
    .join(" • ");

export default function JobsHero({
  searchTerm,
  setSearchTerm,
  location,
  setLocation,
  onSearch,
  totalJobsCount,
  sourceBreakdown,
  lastRefresh,
}) {
  return (
    <Card className="overflow-hidden">
      <div className="p-8 sm:p-10 bg-linear-to-br from-[#f5f9ff] via-white to-[#eef8f3] dark:from-slate-900/40 dark:via-surface dark:to-slate-900/40">
        <div className="grid lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.9fr)] gap-8">
          <div className="space-y-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/8 px-4 py-2 text-sm font-medium text-primary">
                <Sparkles className="size-4" />
                AI-assisted opportunity discovery
              </div>
              <h1 className="mt-4 font-display text-4xl sm:text-5xl leading-tight text-text-primary">
                Find roles that actually fit your profile
              </h1>
              <p className="mt-3 max-w-2xl text-text-secondary text-lg leading-7">
                Browse verified job openings across top tech companies and get AI-powered recommendations.
              </p>
            </div>

            <Card className="p-4 sm:p-5 bg-white/90 dark:bg-surface/90">
              <div className="grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] gap-3">
                <label className="rounded-2xl border border-border bg-white dark:bg-surface px-4 py-3 flex items-center gap-3">
                  <Search className="size-4 text-text-secondary" />
                  <input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && onSearch()}
                    placeholder="Search title, company, or skills"
                    className="w-full bg-transparent outline-none text-text-primary"
                  />
                </label>
                <label className="rounded-2xl border border-border bg-white dark:bg-surface px-4 py-3 flex items-center gap-3">
                  <MapPin className="size-4 text-text-secondary self-start mt-1" />
                  <div className="w-full">
                    <input
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && onSearch()}
                      placeholder="e.g. Bangalore; Pune; Mumbai"
                      className="w-full bg-transparent outline-none text-text-primary"
                    />
                    <p className="mt-1 text-xs text-text-tertiary">
                      Use <span className="font-semibold">;</span> to search multiple cities.
                    </p>
                  </div>
                </label>
                <Button onClick={onSearch} className="justify-center">
                  Search
                </Button>
              </div>
            </Card>
          </div>

          <Card className="p-6 bg-white/90 dark:bg-surface/90">
            <div className="grid gap-4">
              <div className="rounded-2xl bg-surface-2 p-4">
                <p className="text-sm text-text-secondary">Verified Jobs Loaded</p>
                <p className="mt-2 text-3xl font-semibold text-text-primary">{totalJobsCount}</p>
                {sourceBreakdown && Object.keys(sourceBreakdown).length > 0 ? (
                  <p className="mt-2 text-xs text-text-secondary">
                    {formatSourceBreakdown(sourceBreakdown)}
                  </p>
                ) : null}
              </div>
              <div className="rounded-2xl border border-dashed border-border p-4">
                <p className="text-sm text-text-secondary">Recommendation Status</p>
                <p className="mt-2 text-sm text-text-primary">
                  {lastRefresh
                    ? `Last synced ${lastRefresh.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                    : "Personalized AI recommendations load for job seekers."}
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </Card>
  );
}
