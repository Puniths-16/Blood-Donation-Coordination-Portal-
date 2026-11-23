import {
  db,
  syncAllBloodReportFreshness,
  type DbBloodReportRow,
  type DbBloodRequestRow,
  type DbDonorResponseRow,
  type DbDonorRow,
  type DbHospitalRow,
} from '../db.ts';
import {
  evaluateBloodReportFreshness,
  type BloodComponent,
  type BloodGroup,
} from './domainRules.ts';

/**
 * Component-aware blood group compatibility table.
 * Returns the list of compatible DONOR blood groups for a given RECIPIENT blood group
 * and requested blood component.
 *
 * - Whole Blood & PRBC: Standard red-cell ABO + Rh compatibility.
 * - Fresh Frozen Plasma (FFP) & Cryoprecipitate: Reverse ABO plasma compatibility.
 * - Platelets: ABO-compatible / identical donor pool with Rh preference noted in scoring.
 */
const RED_CELL_COMPATIBLE_DONORS: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
};

const PLASMA_COMPATIBLE_DONORS: Record<BloodGroup, BloodGroup[]> = {
  'AB+': ['AB+', 'AB-'],
  'AB-': ['AB-', 'AB+'],
  'A+': ['A+', 'A-', 'AB+', 'AB-'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'B+': ['B+', 'B-', 'AB+', 'AB-'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

const PLATELET_COMPATIBLE_DONORS: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-', 'AB-'],
  'A+': ['A+', 'A-', 'O+', 'O-', 'AB+', 'AB-'],
  'B-': ['B-', 'O-', 'AB-'],
  'B+': ['B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
};

export function getCompatibleDonorBloodGroups(
  recipientGroup: BloodGroup,
  component: BloodComponent,
): BloodGroup[] {
  if (component === 'Fresh Frozen Plasma (FFP)' || component === 'Cryoprecipitate') {
    return PLASMA_COMPATIBLE_DONORS[recipientGroup];
  }
  if (component === 'Platelets') {
    return PLATELET_COMPATIBLE_DONORS[recipientGroup];
  }
  return RED_CELL_COMPATIBLE_DONORS[recipientGroup];
}

function normalizeLocationTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

interface LocationScoreResult {
  points: number;
  tierLabel: 'Same Area' | 'Nearby Area' | 'Same City / Regional';
  reason: string;
}

/**
 * Deterministic Location Score (up to 40 points):
 * - 40 pts: Same area / exact locality match with request or hospital locality
 * - 25 pts: Nearby area (same city / shared locality-city token)
 * - 10 pts: Regional / broader match
 */
function evaluateLocationProximity(
  donorLocation: string,
  donorAddress: string,
  requestLocation: string,
  hospitalLocation: string,
  hospitalCity: string,
): LocationScoreResult {
  const normDonorLoc = donorLocation.trim().toLowerCase();
  const normReqLoc = requestLocation.trim().toLowerCase();
  const normHospLoc = hospitalLocation.trim().toLowerCase();
  const normHospCity = hospitalCity.trim().toLowerCase();

  // Exact area/locality match
  if (
    normDonorLoc === normReqLoc ||
    normDonorLoc === normHospLoc ||
    (normHospLoc.length >= 3 && normDonorLoc.includes(normHospLoc)) ||
    (normDonorLoc.length >= 3 && normHospLoc.includes(normDonorLoc)) ||
    (normReqLoc.length >= 3 && normDonorLoc.includes(normReqLoc)) ||
    (normDonorLoc.length >= 3 && normReqLoc.includes(normDonorLoc))
  ) {
    return {
      points: 40,
      tierLabel: 'Same Area',
      reason: `Location match: Same area (+40 pts · ${donorLocation})`,
    };
  }

  const donorTokens = new Set([
    ...normalizeLocationTokens(donorLocation),
    ...normalizeLocationTokens(donorAddress),
  ]);
  const targetAreaTokens = new Set([
    ...normalizeLocationTokens(requestLocation),
    ...normalizeLocationTokens(hospitalLocation),
  ]);
  const cityTokens = new Set(normalizeLocationTokens(hospitalCity));

  let sharedAreaToken = false;
  for (const tok of targetAreaTokens) {
    if (donorTokens.has(tok)) {
      sharedAreaToken = true;
      break;
    }
  }

  let sharedCityToken = false;
  for (const tok of cityTokens) {
    if (donorTokens.has(tok)) {
      sharedCityToken = true;
      break;
    }
  }

  if (sharedAreaToken) {
    return {
      points: 25,
      tierLabel: 'Nearby Area',
      reason: `Location match: Nearby area (+25 pts · ${donorLocation})`,
    };
  }

  if (
    sharedCityToken ||
    (normHospCity.length >= 3 &&
      (normDonorLoc.includes(normHospCity) || donorAddress.toLowerCase().includes(normHospCity)))
  ) {
    return {
      points: 10,
      tierLabel: 'Same City / Regional',
      reason: `Location match: Same city (+10 pts · ${donorLocation})`,
    };
  }

  return {
    points: 10,
    tierLabel: 'Same City / Regional',
    reason: `Location match: Regional pool (+10 pts · ${donorLocation})`,
  };
}

export interface RankedMatchedDonor {
  donorId: string;
  userId: string;
  donorName: string;
  donorEmail: string;
  bloodGroup: BloodGroup;
  isExactBloodGroup: boolean;
  location: string;
  address: string;
  contactNumber: string;
  age: number;
  gender: string;
  lastDonationDate: string | null;
  availability: 'available' | 'unavailable';
  latestReportId: string;
  latestReportTestDate: string;
  latestReportAge: number;
  latestReportFreshness: string;
  matchingScore: number;
  locationScore: number;
  availabilityScore: number;
  profileScore: number;
  locationTier: 'Same Area' | 'Nearby Area' | 'Same City / Regional';
  matchingReasons: string[];
  existingResponseStatus: 'Notified' | 'Accepted' | 'Declined' | null;
  existingResponseId: string | null;
  existingResponseNote: string | null;
}

export interface MatchingExclusionSummary {
  totalCompatibleDonors: number;
  excludedUnavailableOrInactive: number;
  excludedUnapprovedReport: number;
  excludedReportOlderThan14Days: number;
  excludedSelfRequester: number;
}

export interface DonorMatchingResult {
  compatibleBloodGroups: BloodGroup[];
  matchedDonors: RankedMatchedDonor[];
  exclusionSummary: MatchingExclusionSummary;
}

/**
 * Rule-Based Donor Matching & 100-Point Ranking Engine (Increment 4)
 *
 * Mandatory Gates (ALL required):
 * 1. User account is active & donor profile is active
 * 2. Donor availability is 'available'
 * 3. Donor is not the requester themselves
 * 4. Donor blood group is compatible for the requested blood component
 * 5. Latest blood report is Hospital-Approved AND within 14 days of blood test date ('Recent')
 *
 * 100-Point Ranking Breakdown:
 * - Location Proximity: 40 (Same Area) / 25 (Nearby Area) / 10 (Same City / Regional)
 * - Availability: 30 pts (Available)
 * - Active Verified Profile & Fresh Report: 30 pts
 */
export function runDonorMatchingEngine(
  requestRow: DbBloodRequestRow,
  hospitalRow: DbHospitalRow | null,
): DonorMatchingResult {
  syncAllBloodReportFreshness();

  const compatibleGroups = getCompatibleDonorBloodGroups(
    requestRow.blood_group,
    requestRow.blood_component,
  );
  const compatibleSet = new Set<BloodGroup>(compatibleGroups);

  const donorRows = db
    .prepare(
      `
      SELECT
        d.*,
        u.full_name AS user_full_name,
        u.email AS user_email,
        u.account_status AS user_account_status
      FROM donors d
      JOIN users u ON u.user_id = d.user_id
      ORDER BY d.created_at ASC
    `,
    )
    .all() as Array<
    DbDonorRow & {
      user_full_name: string;
      user_email: string;
      user_account_status: string;
    }
  >;

  const latestReportStmt = db.prepare(
    'SELECT * FROM blood_reports WHERE donor_id = ? AND is_latest = 1 LIMIT 1',
  );

  const existingResponses = db
    .prepare('SELECT * FROM donor_responses WHERE request_id = ?')
    .all(requestRow.request_id) as DbDonorResponseRow[];
  const responseByDonorId = new Map<string, DbDonorResponseRow>(
    existingResponses.map((r) => [r.donor_id, r]),
  );

  const exclusionSummary: MatchingExclusionSummary = {
    totalCompatibleDonors: 0,
    excludedUnavailableOrInactive: 0,
    excludedUnapprovedReport: 0,
    excludedReportOlderThan14Days: 0,
    excludedSelfRequester: 0,
  };

  const matchedDonors: RankedMatchedDonor[] = [];

  for (const donor of donorRows) {
    if (!compatibleSet.has(donor.blood_group)) {
      continue;
    }
    exclusionSummary.totalCompatibleDonors += 1;

    if (donor.user_id === requestRow.requester_id) {
      exclusionSummary.excludedSelfRequester += 1;
      continue;
    }

    if (
      donor.user_account_status !== 'active' ||
      donor.donor_profile_status !== 'active' ||
      donor.availability !== 'available'
    ) {
      exclusionSummary.excludedUnavailableOrInactive += 1;
      continue;
    }

    const latestReport = latestReportStmt.get(donor.donor_id) as DbBloodReportRow | undefined;
    if (!latestReport || latestReport.hospital_verification_status !== 'Approved') {
      exclusionSummary.excludedUnapprovedReport += 1;
      continue;
    }

    const freshness = evaluateBloodReportFreshness(latestReport.blood_test_date);
    // Strict mandatory filter: hospital-approved blood report within 14 days of blood test date
    if (freshness.reportAge > 14 || freshness.freshnessStatus !== 'Recent') {
      exclusionSummary.excludedReportOlderThan14Days += 1;
      continue;
    }

    const locResult = evaluateLocationProximity(
      donor.location,
      donor.address,
      requestRow.location,
      hospitalRow?.location ?? requestRow.hospital_location,
      hospitalRow?.city ?? requestRow.location,
    );

    const availabilityScore = 30;
    const profileScore = 30;
    const totalScore = locResult.points + availabilityScore + profileScore;
    const isExact = donor.blood_group === requestRow.blood_group;

    const reasons = [
      isExact
        ? `Exact blood group match (${donor.blood_group} for ${requestRow.blood_component})`
        : `Component-compatible group (${donor.blood_group} compatible for ${requestRow.blood_group} ${requestRow.blood_component})`,
      locResult.reason,
      'Availability: Currently Available (+30 pts)',
      `Verified Profile: Active donor with hospital-approved blood report tested ${freshness.reportAge}d ago (+30 pts)`,
    ];

    const existingResp = responseByDonorId.get(donor.donor_id);

    matchedDonors.push({
      donorId: donor.donor_id,
      userId: donor.user_id,
      donorName: donor.user_full_name,
      donorEmail: donor.user_email,
      bloodGroup: donor.blood_group,
      isExactBloodGroup: isExact,
      location: donor.location,
      address: donor.address,
      contactNumber: donor.contact_number,
      age: donor.age,
      gender: donor.gender,
      lastDonationDate: donor.last_donation_date,
      availability: donor.availability,
      latestReportId: latestReport.report_id,
      latestReportTestDate: latestReport.blood_test_date,
      latestReportAge: freshness.reportAge,
      latestReportFreshness: freshness.freshnessStatus,
      matchingScore: totalScore,
      locationScore: locResult.points,
      availabilityScore,
      profileScore,
      locationTier: locResult.tierLabel,
      matchingReasons: reasons,
      existingResponseStatus: existingResp?.response_status ?? null,
      existingResponseId: existingResp?.response_id ?? null,
      existingResponseNote: existingResp?.response_note ?? null,
    });
  }

  // Deterministic ranking: highest score first, exact blood group match tie-breaker,
  // then fresher blood report (smaller reportAge), then donor name.
  matchedDonors.sort((a, b) => {
    if (b.matchingScore !== a.matchingScore) return b.matchingScore - a.matchingScore;
    if (a.isExactBloodGroup !== b.isExactBloodGroup) return a.isExactBloodGroup ? -1 : 1;
    if (a.latestReportAge !== b.latestReportAge) return a.latestReportAge - b.latestReportAge;
    return a.donorName.localeCompare(b.donorName);
  });

  return {
    compatibleBloodGroups: compatibleGroups,
    matchedDonors,
    exclusionSummary,
  };
}
