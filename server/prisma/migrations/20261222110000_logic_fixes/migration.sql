-- Logic-fixes pass: additive only, safe on existing data.
-- Reporter's own wizard urgency, kept separate from final priority.
ALTER TABLE "issues" ADD COLUMN "reporter_urgency" "IssuePriority";
