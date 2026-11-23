export type FreshnessStatus = 'Recent' | 'Renewal Reminder' | 'Outdated';
export type RequestPriority = 'Normal' | 'Moderate' | 'Urgent' | 'Critical' | 'Past Due';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const BLOOD_COMPONENTS = [
  'Whole Blood',
  'Packed Red Blood Cells (PRBC)',
  'Platelets',
  'Fresh Frozen Plasma (FFP)',
  'Cryoprecipitate',
] as const;
export type BloodComponent = (typeof BLOOD_COMPONENTS)[number];

export const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'] as const;
export type Gender = (typeof GENDERS)[number];

/**
 * Parses a YYYY-MM-DD date string into UTC midnight timestamp for deterministic day math.
 */
function parseUtcDateOnly(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt.getTime();
}

function getTodayUtcMidnight(): number {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export function isValidDateOnlyString(dateStr: string): boolean {
  return parseUtcDateOnly(dateStr) !== null;
}

export function isFutureDateOnly(dateStr: string): boolean {
  const target = parseUtcDateOnly(dateStr);
  if (target === null) return false;
  return target > getTodayUtcMidnight();
}

export interface ReportFreshnessResult {
  reportAge: number;
  freshnessStatus: FreshnessStatus;
  noticeMessage: string | null;
  excludedFromMatchingByAge: boolean;
}

/**
 * Project-defined blood report freshness rules calculated strictly from `bloodTestDate`
 * (NOT upload date):
 * - 0–14 days: Recent
 * - 15–20 days: Renewal Reminder
 * - 21+ days: Outdated (temporarily excluded from donor matching)
 */
export function evaluateBloodReportFreshness(bloodTestDate: string): ReportFreshnessResult {
  const testTs = parseUtcDateOnly(bloodTestDate);
  const todayTs = getTodayUtcMidnight();
  const rawDays = testTs === null ? 999 : Math.floor((todayTs - testTs) / 86_400_000);
  const reportAge = Math.max(0, rawDays);

  if (reportAge <= 14) {
    return {
      reportAge,
      freshnessStatus: 'Recent',
      noticeMessage: null,
      excludedFromMatchingByAge: false,
    };
  }

  if (reportAge <= 20) {
    return {
      reportAge,
      freshnessStatus: 'Renewal Reminder',
      noticeMessage: 'Your blood report is getting old. Please upload your latest blood report.',
      excludedFromMatchingByAge: false,
    };
  }

  return {
    reportAge,
    freshnessStatus: 'Outdated',
    noticeMessage:
      'Your blood report is outdated. Please upload a newly tested blood report to update your donor profile.',
    excludedFromMatchingByAge: true,
  };
}

export interface RequestPriorityResult {
  daysRemaining: number;
  requestPriority: RequestPriority;
}

/**
 * Automatic administrative request priority calculation from `requiredDate`:
 * - > 7 days: Normal
 * - 4–7 days: Moderate
 * - 2–3 days: Urgent
 * - 0–1 day: Critical
 * - < 0 days: Past Due
 */
export function calculateDynamicRequestPriority(requiredDate: string): RequestPriorityResult {
  const requiredTs = parseUtcDateOnly(requiredDate);
  const todayTs = getTodayUtcMidnight();
  const daysRemaining =
    requiredTs === null ? 0 : Math.floor((requiredTs - todayTs) / 86_400_000);

  if (daysRemaining < 0) {
    return { daysRemaining, requestPriority: 'Past Due' };
  }
  if (daysRemaining <= 1) {
    return { daysRemaining, requestPriority: 'Critical' };
  }
  if (daysRemaining <= 3) {
    return { daysRemaining, requestPriority: 'Urgent' };
  }
  if (daysRemaining <= 7) {
    return { daysRemaining, requestPriority: 'Moderate' };
  }
  return { daysRemaining, requestPriority: 'Normal' };
}
