import { useState } from "react";
import { ChevronDown, ChevronUp, Lightbulb, LoaderCircle, Sparkles, TrendingUp, Zap } from "lucide-react";
import Card from "../ui/Card";

export default function InsightsPanel({ insights, loading }) {
  const [expanded, setExpanded] = useState(true);

  if (loading) {
    return (
      <Card className="p-5 mt-6 border-primary/20 bg-linear-to-r from-primary/5 to-transparent">
        <div className="flex items-center gap-3 text-text-secondary">
          <LoaderCircle className="size-5 animate-spin text-primary" />
          <span className="text-sm font-medium">Generating AI insights...</span>
        </div>
      </Card>
    );
  }

  if (!insights) return null;

  return (
    <Card className="mt-6 border-primary/20 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full p-5 flex items-center justify-between gap-3 bg-linear-to-r from-primary/5 to-transparent hover:from-primary/8 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-lg bg-primary/15">
            <Lightbulb className="size-4.5 text-primary" />
          </div>
          <div className="text-left">
            <p className="font-semibold text-text-primary">AI Career Insights</p>
            <p className="text-xs text-text-secondary">Powered by Gemini</p>
          </div>
        </div>
        {expanded ? <ChevronUp className="size-4 text-text-secondary" /> : <ChevronDown className="size-4 text-text-secondary" />}
      </button>

      {expanded ? (
        <div className="px-5 pb-5 space-y-5">
          {/* Gap Analysis */}
          {insights.gap_analysis ? (
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-4">
              <p className="text-sm font-semibold text-amber-800 flex items-center gap-2">
                <TrendingUp className="size-4" />
                Gap Analysis
              </p>
              <p className="mt-1.5 text-sm text-amber-700">{insights.gap_analysis}</p>
            </div>
          ) : null}

          {/* Profile Tips */}
          {insights.profile_tips?.length ? (
            <div>
              <p className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-3">
                <Zap className="size-4 text-primary" />
                Profile Tips
              </p>
              <div className="grid gap-2">
                {insights.profile_tips.map((tip, i) => (
                  <div key={`tip-${i}`} className="flex items-start gap-3 rounded-lg bg-surface-2 p-3">
                    <span className="grid size-6 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <p className="text-sm text-text-secondary">{tip}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Match Reasons */}
          {insights.match_reasons && Object.keys(insights.match_reasons).length ? (
            <div>
              <p className="text-sm font-semibold text-text-primary mb-3">Why these jobs match you</p>
              <div className="grid gap-2">
                {Object.entries(insights.match_reasons).slice(0, 5).map(([title, reason]) => (
                  <div key={title} className="flex items-start gap-3 text-sm">
                    <Sparkles className="size-4 text-primary mt-0.5 shrink-0" />
                    <div>
                      <span className="font-medium text-text-primary">{title}:</span>{" "}
                      <span className="text-text-secondary">{reason}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
