// Asset health score 0-100, computed ONLY from real fields:
// start 100
//  condition: EXCELLENT 0, GOOD -5, FAIR -18, POOR -35, DAMAGED -55
//  status: OUT_OF_SERVICE -25, UNDER_MAINTENANCE -12,
//          UNDER_INSPECTION -8, ISSUE_REPORTED -6, RETIRED -> 0
//  each open issue -6 (max -24); any open CRITICAL extra -12
//  repeat failures: issues in last 90 days beyond first, -5 each (max -20)
//  service overdue: -2 per week overdue (max -20); no next date -5
// Clamped 0-100. Label: >=85 Excellent, >=65 Good, >=45 Fair, else Poor.
const CONDITION_PENALTY = {
  EXCELLENT: 0,
  GOOD: 5,
  FAIR: 18,
  POOR: 35,
  DAMAGED: 55,
};
const STATUS_PENALTY = {
  OPERATIONAL: 0,
  ISSUE_REPORTED: 6,
  UNDER_INSPECTION: 8,
  UNDER_MAINTENANCE: 12,
  OUT_OF_SERVICE: 25,
  RETIRED: 100,
};

export function healthScore(asset, { openIssues = 0, openCritical = 0, recentIssues = 0 } = {}) {
  if (asset.status === 'RETIRED') return 0;
  let score = 100;
  score -= CONDITION_PENALTY[asset.condition] ?? 10;
  score -= STATUS_PENALTY[asset.status] ?? 0;
  score -= Math.min(24, openIssues * 6);
  if (openCritical > 0) score -= 12;
  score -= Math.min(20, Math.max(0, recentIssues - 1) * 5);
  if (asset.nextServiceDate) {
    const overdueDays =
      (Date.now() - new Date(asset.nextServiceDate).getTime()) / 86400000;
    if (overdueDays > 0) score -= Math.min(20, Math.ceil(overdueDays / 7) * 2);
  } else {
    score -= 5;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function healthLabel(score) {
  if (score >= 85) return 'Excellent';
  if (score >= 65) return 'Good';
  if (score >= 45) return 'Fair';
  return 'Poor';
}
