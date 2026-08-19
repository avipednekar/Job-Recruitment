import { Link } from "react-router-dom";
import { Target } from "lucide-react";
import Card from "../ui/Card";
import Button from "../ui/Button";

export default function ProfileIncompleteCTA({ completeness }) {
  if (!completeness || completeness.score >= 75) return null;

  const missing = [];
  if (!completeness.has_skills) missing.push("skills");
  if (!completeness.has_experience) missing.push("experience");
  if (!completeness.has_location) missing.push("location");
  if (!completeness.has_education) missing.push("education");

  return (
    <Card className="p-6 border-amber-200 bg-linear-to-r from-amber-50 to-white">
      <div className="flex items-start gap-4">
        <div className="grid size-12 place-items-center rounded-2xl bg-amber-100">
          <Target className="size-6 text-amber-600" />
        </div>
        <div className="flex-1">
          <h3 className="font-semibold text-text-primary">Complete your profile for better recommendations</h3>
          <p className="mt-1 text-sm text-text-secondary">
            Your profile is {completeness.score}% complete. Add your {missing.join(", ")} to unlock more accurate AI-matched jobs.
          </p>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex-1 h-2 rounded-full bg-amber-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{ width: `${completeness.score}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-amber-700">{completeness.score}%</span>
          </div>
          <Link to="/setup-profile" className="mt-4 inline-block">
            <Button variant="secondary" className="text-sm">Complete profile</Button>
          </Link>
        </div>
      </div>
    </Card>
  );
}
