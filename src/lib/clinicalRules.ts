import type {
  BloodComponent,
  BloodGroup,
  FreshnessStatus,
  Gender,
  RequestPriority,
} from '../types/user.ts';

export const BLOOD_GROUPS: readonly BloodGroup[] = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
];

export const BLOOD_COMPONENTS: readonly BloodComponent[] = [
  'Whole Blood',
  'Packed Red Blood Cells (PRBC)',
  'Platelets',
  'Fresh Frozen Plasma (FFP)',
  'Cryoprecipitate',
];

export const GENDERS: readonly Gender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toUtcMidnightMs(dateStr: string): number | null {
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

function getTodayUtcMidnightMs(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

export interface FreshnessPreview {
  reportAge: number;
  freshnessStatus: FreshnessStatus;
  noticeMessage: string | null;
  excludedFromMatchingByAge: boolean;
  isFuture: boolean;
}

/**
 * Mirrors the server-side blood test date freshness rule for live form feedback.
 * 0–14 days -> Recent
 * 15–20 days -> Renewal Reminder
 * 21+ days -> Outdated
 */
export function previewReportFreshness(bloodTestDate: string): FreshnessPreview | null {
  const testMs = toUtcMidnightMs(bloodTestDate);
  if (testMs === null) return null;

  const todayMs = getTodayUtcMidnightMs();
  const diffDays = Math.floor((todayMs - testMs) / MS_PER_DAY);

  if (diffDays < 0) {
    return {
      reportAge: diffDays,
      freshnessStatus: 'Recent',
      noticeMessage: 'Blood test date cannot be in the future.',
      excludedFromMatchingByAge: false,
      isFuture: true,
    };
  }

  if (diffDays <= 14) {
    return {
      reportAge: diffDays,
      freshnessStatus: 'Recent',
      noticeMessage: null,
      excludedFromMatchingByAge: false,
      isFuture: false,
    };
  }

  if (diffDays <= 20) {
    return {
      reportAge: diffDays,
      freshnessStatus: 'Renewal Reminder',
      noticeMessage: 'Your blood report is getting old. Please upload your latest blood report.',
      excludedFromMatchingByAge: false,
      isFuture: false,
    };
  }

  return {
    reportAge: diffDays,
    freshnessStatus: 'Outdated',
    noticeMessage:
      'Your blood report is outdated. Please upload a newly tested blood report to update your donor profile.',
    excludedFromMatchingByAge: true,
    isFuture: false,
  };
}

export interface PriorityPreview {
  daysRemaining: number;
  requestPriority: RequestPriority;
}

/**
 * Mirrors server-side administrative coordination priority calculation.
 * >7 days -> Normal | 4-7 days -> Moderate | 2-3 days -> Urgent | 0-1 day -> Critical | <0 -> Past Due
 */
export function previewRequestPriority(requiredDate: string): PriorityPreview | null {
  const reqMs = toUtcMidnightMs(requiredDate);
  if (reqMs === null) return null;

  const todayMs = getTodayUtcMidnightMs();
  const daysRemaining = Math.floor((reqMs - todayMs) / MS_PER_DAY);

  if (daysRemaining < 0) return { daysRemaining, requestPriority: 'Past Due' };
  if (daysRemaining <= 1) return { daysRemaining, requestPriority: 'Critical' };
  if (daysRemaining <= 3) return { daysRemaining, requestPriority: 'Urgent' };
  if (daysRemaining <= 7) return { daysRemaining, requestPriority: 'Moderate' };
  return { daysRemaining, requestPriority: 'Normal' };
}

export function getFreshnessTextClass(status: FreshnessStatus): string {
  switch (status) {
    case 'Recent':
      return 'text-emerald-700';
    case 'Renewal Reminder':
      return 'text-amber-700';
    case 'Outdated':
      return 'text-red-700';
  }
}

export function getPriorityTextClass(priority: RequestPriority): string {
  switch (priority) {
    case 'Normal':
      return 'text-emerald-700';
    case 'Moderate':
      return 'text-amber-700';
    case 'Urgent':
      return 'text-orange-700';
    case 'Critical':
      return 'text-red-700';
    case 'Past Due':
      return 'text-slate-600';
  }
}

export function formatDate(dateInput: string | null | undefined): string {
  if (!dateInput) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput.trim());
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
