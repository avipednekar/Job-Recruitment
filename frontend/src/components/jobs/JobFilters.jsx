import { Briefcase, DollarSign, Filter, MapPin, RotateCcw, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import Card from "../ui/Card";
import Button from "../ui/Button";

const JOB_TYPES = ["Full-time", "Part-time", "Contract", "Internship"];
const EXP_LEVELS = ["Entry Level", "1-3 yrs", "3+ yrs", "5+ yrs", "Lead / Manager"];

function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
        active
          ? "border-primary bg-primary text-white shadow-sm shadow-primary/25"
          : "border-border bg-white dark:bg-surface text-text-secondary hover:border-primary/40 hover:text-text-primary"
      }`}
    >
      {children}
    </button>
  );
}

export default function JobFilters({
  searchTerm,
  setSearchTerm,
  location,
  setLocation,
  onSearch,
  remoteOnly,
  setRemoteOnly,
  selectedTypes,
  setSelectedTypes,
  selectedLevels,
  setSelectedLevels,
  salaryMin,
  setSalaryMin,
  visibleCount,
  totalCount,
  onClearFilters,
}) {
  const toggleValue = (value, current, setter) => {
    setter(current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  };

  const isFiltering =
    selectedTypes.length > 0 ||
    selectedLevels.length > 0 ||
    remoteOnly ||
    salaryMin > 0 ||
    Boolean(searchTerm.trim()) ||
    Boolean(location.trim());

  return (
    <Card className="p-4 sm:p-5 bg-white dark:bg-surface border-border shadow-sm space-y-4">
      {/* ── Top Row: Search & Location Inputs ── */}
      <div className="grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] gap-3">
        <label className="rounded-xl border border-border bg-surface-2 dark:bg-surface px-3.5 py-2.5 flex items-center gap-3 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/10 transition-all">
          <Search className="size-4 text-text-secondary shrink-0" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSearch()}
            placeholder="Search job title, company, or skills"
            className="w-full bg-transparent outline-none text-sm text-text-primary placeholder:text-text-tertiary"
          />
        </label>

        <label className="rounded-xl border border-border bg-surface-2 dark:bg-surface px-3.5 py-2.5 flex items-center gap-3 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/10 transition-all">
          <MapPin className="size-4 text-text-secondary shrink-0" />
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSearch()}
            placeholder="Location (e.g. Bangalore, Pune, Remote)"
            className="w-full bg-transparent outline-none text-sm text-text-primary placeholder:text-text-tertiary"
          />
        </label>

        <Button onClick={onSearch} className="justify-center h-full px-6">
          <Search className="size-4" />
          Search
        </Button>
      </div>

      {/* ── Bottom Row: Filter Chips & Controls ── */}
      <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-text-tertiary uppercase tracking-wider flex items-center gap-1.5 mr-1">
            <SlidersHorizontal className="size-3.5" />
            Filters:
          </span>

          {/* Work style */}
          <FilterChip active={remoteOnly} onClick={() => setRemoteOnly((v) => !v)}>
            ⚡ Remote only
          </FilterChip>

          {/* Job Types */}
          {JOB_TYPES.map((type) => (
            <FilterChip
              key={type}
              active={selectedTypes.includes(type)}
              onClick={() => toggleValue(type, selectedTypes, setSelectedTypes)}
            >
              {type}
            </FilterChip>
          ))}

          {/* Experience Levels */}
          {EXP_LEVELS.map((level) => (
            <FilterChip
              key={level}
              active={selectedLevels.includes(level)}
              onClick={() => toggleValue(level, selectedLevels, setSelectedLevels)}
            >
              {level}
            </FilterChip>
          ))}

          {/* Minimum Salary Slider in compact pill */}
          <div className="flex items-center gap-2 px-3 py-1 rounded-xl border border-border bg-surface-2 dark:bg-surface text-xs font-medium text-text-secondary">
            <span className="shrink-0 font-semibold">${salaryMin}k+</span>
            <input
              type="range"
              min={0}
              max={300}
              step={10}
              value={salaryMin}
              onChange={(e) => setSalaryMin(Number(e.target.value))}
              className="w-20 sm:w-24 accent-primary cursor-pointer h-1.5"
              title={`Minimum Salary: $${salaryMin}k+`}
            />
          </div>
        </div>

        {/* Right side: Clear filters & count indicator */}
        <div className="flex items-center gap-3">
          {isFiltering ? (
            <span className="text-xs font-medium text-text-secondary">
              Showing <strong className="text-text-primary">{visibleCount}</strong> of {totalCount} jobs
            </span>
          ) : (
            <span className="text-xs font-medium text-text-tertiary">
              {totalCount} jobs available
            </span>
          )}

          {isFiltering ? (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline transition-all"
            >
              <RotateCcw className="size-3" />
              Reset
            </button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
