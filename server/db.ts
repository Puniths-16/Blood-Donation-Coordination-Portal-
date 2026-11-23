import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  calculateDynamicRequestPriority,
  evaluateBloodReportFreshness,
  type BloodComponent,
  type BloodGroup,
  type FreshnessStatus,
  type Gender,
  type RequestPriority,
} from './services/domainRules.ts';

export type UserRole = 'user' | 'hospital' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type DonorAvailability = 'available' | 'unavailable';
export type DonorProfileStatus = 'active' | 'inactive';
export type HospitalReportVerificationStatus =
  | 'Pending Hospital Review'
  | 'Approved'
  | 'Rejected';
export type HospitalVerificationStatus = 'Pending Verification' | 'Approved' | 'Rejected';

export interface DbUserRow {
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  location: string;
  password_hash: string;
  role: UserRole;
  account_status: AccountStatus;
  created_at: string;
  updated_at: string;
}

export interface SafeUser {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  location: string;
  role: UserRole;
  accountStatus: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DbDonorRow {
  donor_id: string;
  user_id: string;
  age: number;
  gender: Gender;
  blood_group: BloodGroup;
  location: string;
  address: string;
  contact_number: string;
  last_donation_date: string | null;
  availability: DonorAvailability;
  donor_profile_status: DonorProfileStatus;
  additional_info: string | null;
  created_at: string;
  updated_at: string;
}

export interface SafeDonor {
  donorId: string;
  userId: string;
  age: number;
  gender: Gender;
  bloodGroup: BloodGroup;
  location: string;
  address: string;
  contactNumber: string;
  lastDonationDate: string | null;
  availability: DonorAvailability;
  donorProfileStatus: DonorProfileStatus;
  additionalInfo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DbBloodReportRow {
  report_id: string;
  donor_id: string;
  file_location: string;
  original_file_name: string;
  mime_type: string;
  file_size: number;
  blood_test_date: string;
  upload_date: string;
  report_age: number;
  freshness_status: FreshnessStatus;
  hospital_verification_status: HospitalReportVerificationStatus;
  reviewed_by: string | null;
  review_date: string | null;
  rejection_reason: string | null;
  is_latest: number;
}

export interface SafeBloodReport {
  reportId: string;
  donorId: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  bloodTestDate: string;
  uploadDate: string;
  reportAge: number;
  freshnessStatus: FreshnessStatus;
  noticeMessage: string | null;
  excludedFromMatchingByAge: boolean;
  hospitalVerificationStatus: HospitalReportVerificationStatus;
  reviewedBy: string | null;
  reviewDate: string | null;
  rejectionReason: string | null;
  isLatest: boolean;
}

export interface DbBloodRequestRow {
  request_id: string;
  requester_id: string;
  hospital_id: string | null;
  hospital_name: string;
  hospital_location: string;
  is_unlisted_hospital: number;
  patient_reference: string;
  blood_group: BloodGroup;
  blood_component: BloodComponent;
  units_required: number;
  required_date: string;
  location: string;
  contact_number: string;
  additional_info: string | null;
  request_priority: RequestPriority;
  request_status: string;
  is_rare_or_limited: number;
  rare_reason: string | null;
  coordination_fee_amount: number;
  created_at: string;
  updated_at: string;
}

export type PaymentStatus = 'Pending' | 'Successful' | 'Failed';
export type DonationStatus = 'Completed' | 'Verified';

export interface DbPaymentRow {
  payment_id: string;
  request_id: string;
  user_id: string;
  amount: number;
  payment_method: string;
  transaction_id: string;
  payment_status: PaymentStatus;
  failure_reason: string | null;
  payment_date: string;
  updated_at: string;
}

export interface SafePayment {
  paymentId: string;
  requestId: string;
  userId: string;
  amount: number;
  paymentMethod: string;
  transactionId: string;
  paymentStatus: PaymentStatus;
  failureReason: string | null;
  paymentDate: string;
  updatedAt: string;
}

export interface DbDonationHistoryRow {
  history_id: string;
  donor_id: string;
  request_id: string | null;
  hospital_id: string;
  blood_group: BloodGroup;
  blood_component: BloodComponent;
  units_donated: number;
  donation_date: string;
  donation_status: DonationStatus;
  remarks: string | null;
  recorded_by: string;
  created_at: string;
}

export interface SafeDonationHistory {
  historyId: string;
  donorId: string;
  requestId: string | null;
  hospitalId: string;
  bloodGroup: BloodGroup;
  bloodComponent: BloodComponent;
  unitsDonated: number;
  donationDate: string;
  donationStatus: DonationStatus;
  remarks: string | null;
  recordedBy: string;
  createdAt: string;
}

export interface SafeBloodRequest {
  requestId: string;
  requesterId: string;
  hospitalId: string | null;
  hospitalName: string;
  hospitalLocation: string;
  isUnlistedHospital: boolean;
  patientReference: string;
  bloodGroup: BloodGroup;
  bloodComponent: BloodComponent;
  unitsRequired: number;
  requiredDate: string;
  daysRemaining: number;
  location: string;
  contactNumber: string;
  additionalInfo: string | null;
  requestPriority: RequestPriority;
  requestStatus: string;
  isRareOrLimited: boolean;
  rareReason: string | null;
  coordinationFeeAmount: number;
  latestPayment: SafePayment | null;
  createdAt: string;
  updatedAt: string;
  statusHistory?: SafeRequestStatusHistory[];
  donorMatchStats?: {
    notifiedCount: number;
    acceptedCount: number;
    declinedCount: number;
  };
  donorResponses?: SafeDonorResponseSummary[];
}

export interface DbHospitalRow {
  hospital_id: string;
  user_id: string;
  hospital_name: string;
  registration_number: string;
  address: string;
  city: string;
  location: string;
  email: string;
  phone: string;
  representative_name: string;
  document_location: string;
  document_original_name: string;
  document_mime_type: string;
  document_file_size: number;
  supporting_document_location: string | null;
  supporting_document_original_name: string | null;
  supporting_document_mime_type: string | null;
  supporting_document_file_size: number | null;
  verification_status: HospitalVerificationStatus;
  rejection_reason: string | null;
  verified_by: string | null;
  verification_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface SafeHospital {
  hospitalId: string;
  userId: string;
  hospitalName: string;
  registrationNumber: string;
  address: string;
  city: string;
  location: string;
  email: string;
  phone: string;
  representativeName: string;
  documentOriginalName: string;
  documentMimeType: string;
  documentFileSize: number;
  hasSupportingDocument: boolean;
  supportingDocumentOriginalName: string | null;
  supportingDocumentMimeType: string | null;
  supportingDocumentFileSize: number | null;
  verificationStatus: HospitalVerificationStatus;
  rejectionReason: string | null;
  verifiedBy: string | null;
  verificationDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DbRequestStatusHistoryRow {
  history_id: string;
  request_id: string;
  previous_status: string | null;
  new_status: string;
  updated_by: string;
  updated_by_name: string;
  updated_by_role: string;
  remarks: string | null;
  timestamp: string;
}

export interface SafeRequestStatusHistory {
  historyId: string;
  requestId: string;
  previousStatus: string | null;
  newStatus: string;
  updatedBy: string;
  updatedByName: string;
  updatedByRole: string;
  remarks: string | null;
  timestamp: string;
}

export type DonorResponseStatus = 'Notified' | 'Accepted' | 'Declined';

export interface DbDonorResponseRow {
  response_id: string;
  request_id: string;
  donor_id: string;
  matching_score: number;
  matching_reasons: string;
  response_status: DonorResponseStatus;
  response_note: string | null;
  notified_at: string;
  response_date: string | null;
}

export interface SafeDonorResponseSummary {
  responseId: string;
  requestId: string;
  donorId: string;
  donorName: string;
  donorBloodGroup: BloodGroup;
  donorLocation: string;
  donorContact: string;
  donorLastDonationDate: string | null;
  matchingScore: number;
  matchingReasons: string[];
  responseStatus: DonorResponseStatus;
  responseNote: string | null;
  notifiedAt: string;
  responseDate: string | null;
}

export interface DbNotificationRow {
  notification_id: string;
  recipient_id: string;
  title: string;
  message: string;
  notification_type: string;
  related_record_id: string | null;
  target_route: string;
  is_read: number;
  created_at: string;
}

export interface SafeNotification {
  notificationId: string;
  recipientId: string;
  title: string;
  message: string;
  notificationType: string;
  relatedRecordId: string | null;
  targetRoute: string;
  isRead: boolean;
  createdAt: string;
}

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'portal.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/**
 * Incremental Schema Initialization:
 * - Increment 1: `users` (+ pre-configured protected Admin account)
 * - Increment 2: `donors`, `blood_reports`, `blood_requests`, `hospital_onboarding_requests`
 */
export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      location TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'hospital', 'admin')) DEFAULT 'user',
      account_status TEXT NOT NULL CHECK(account_status IN ('active', 'suspended')) DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

    -- Increment 2: Optional Donor Profiles linked to existing common User accounts
    CREATE TABLE IF NOT EXISTS donors (
      donor_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL CHECK(gender IN ('Male', 'Female', 'Other', 'Prefer not to say')),
      blood_group TEXT NOT NULL CHECK(blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
      location TEXT NOT NULL,
      address TEXT NOT NULL,
      contact_number TEXT NOT NULL,
      last_donation_date TEXT,
      availability TEXT NOT NULL CHECK(availability IN ('available', 'unavailable')) DEFAULT 'available',
      donor_profile_status TEXT NOT NULL CHECK(donor_profile_status IN ('active', 'inactive')) DEFAULT 'active',
      additional_info TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_donors_user_id ON donors(user_id);
    CREATE INDEX IF NOT EXISTS idx_donors_blood_group ON donors(blood_group);

    -- Increment 2: Blood Reports with Test-Date-Based Freshness Monitoring
    CREATE TABLE IF NOT EXISTS blood_reports (
      report_id TEXT PRIMARY KEY,
      donor_id TEXT NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
      file_location TEXT NOT NULL,
      original_file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      blood_test_date TEXT NOT NULL,
      upload_date TEXT NOT NULL,
      report_age INTEGER NOT NULL,
      freshness_status TEXT NOT NULL CHECK(freshness_status IN ('Recent', 'Renewal Reminder', 'Outdated')),
      hospital_verification_status TEXT NOT NULL CHECK(hospital_verification_status IN ('Pending Hospital Review', 'Approved', 'Rejected')) DEFAULT 'Pending Hospital Review',
      reviewed_by TEXT,
      review_date TEXT,
      rejection_reason TEXT,
      is_latest INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_blood_reports_donor_id ON blood_reports(donor_id);
    CREATE INDEX IF NOT EXISTS idx_blood_reports_latest ON blood_reports(donor_id, is_latest);

    -- Increment 2: Blood Requests created by any registered user (normal user or donor)
    CREATE TABLE IF NOT EXISTS blood_requests (
      request_id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      hospital_id TEXT,
      hospital_name TEXT NOT NULL,
      hospital_location TEXT NOT NULL,
      is_unlisted_hospital INTEGER NOT NULL DEFAULT 0,
      patient_reference TEXT NOT NULL,
      blood_group TEXT NOT NULL CHECK(blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
      blood_component TEXT NOT NULL CHECK(blood_component IN ('Whole Blood', 'Packed Red Blood Cells (PRBC)', 'Platelets', 'Fresh Frozen Plasma (FFP)', 'Cryoprecipitate')) DEFAULT 'Whole Blood',
      units_required INTEGER NOT NULL,
      required_date TEXT NOT NULL,
      location TEXT NOT NULL,
      contact_number TEXT NOT NULL,
      additional_info TEXT,
      request_priority TEXT NOT NULL,
      request_status TEXT NOT NULL DEFAULT 'Created',
      is_rare_or_limited INTEGER NOT NULL DEFAULT 0,
      rare_reason TEXT,
      coordination_fee_amount INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_blood_requests_requester ON blood_requests(requester_id);
    CREATE INDEX IF NOT EXISTS idx_blood_requests_status ON blood_requests(request_status);

    -- Increment 2: Unlisted hospital submissions held for Admin review in Increment 3+
    CREATE TABLE IF NOT EXISTS hospital_onboarding_requests (
      lead_id TEXT PRIMARY KEY,
      submitted_by TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      request_id TEXT REFERENCES blood_requests(request_id) ON DELETE SET NULL,
      hospital_name TEXT NOT NULL,
      hospital_location TEXT NOT NULL,
      hospital_contact TEXT,
      status TEXT NOT NULL DEFAULT 'Pending Admin Review',
      created_at TEXT NOT NULL
    );

    -- Increment 3: Separate Hospital Registration & Admin Verification
    CREATE TABLE IF NOT EXISTS hospitals (
      hospital_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
      hospital_name TEXT NOT NULL,
      registration_number TEXT NOT NULL UNIQUE COLLATE NOCASE,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      location TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL,
      representative_name TEXT NOT NULL,
      document_location TEXT NOT NULL,
      document_original_name TEXT NOT NULL,
      document_mime_type TEXT NOT NULL,
      document_file_size INTEGER NOT NULL,
      supporting_document_location TEXT,
      supporting_document_original_name TEXT,
      supporting_document_mime_type TEXT,
      supporting_document_file_size INTEGER,
      verification_status TEXT NOT NULL CHECK(verification_status IN ('Pending Verification', 'Approved', 'Rejected')) DEFAULT 'Pending Verification',
      rejection_reason TEXT,
      verified_by TEXT,
      verification_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_hospitals_user_id ON hospitals(user_id);
    CREATE INDEX IF NOT EXISTS idx_hospitals_status ON hospitals(verification_status);

    -- Increment 3: Timestamped Request Status History Audit Trail
    CREATE TABLE IF NOT EXISTS request_status_history (
      history_id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      updated_by_name TEXT NOT NULL,
      updated_by_role TEXT NOT NULL,
      remarks TEXT,
      timestamp TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_req_history_request_id ON request_status_history(request_id, timestamp);

    -- Increment 4: Matched Donor Notifications & Accept/Decline Responses
    CREATE TABLE IF NOT EXISTS donor_responses (
      response_id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
      donor_id TEXT NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
      matching_score INTEGER NOT NULL,
      matching_reasons TEXT NOT NULL,
      response_status TEXT NOT NULL CHECK(response_status IN ('Notified', 'Accepted', 'Declined')) DEFAULT 'Notified',
      response_note TEXT,
      notified_at TEXT NOT NULL,
      response_date TEXT,
      UNIQUE(request_id, donor_id)
    );

    CREATE INDEX IF NOT EXISTS idx_donor_responses_request ON donor_responses(request_id);
    CREATE INDEX IF NOT EXISTS idx_donor_responses_donor ON donor_responses(donor_id);

    -- Increment 4: Unified In-App Notification Center (All Roles)
    CREATE TABLE IF NOT EXISTS notifications (
      notification_id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      notification_type TEXT NOT NULL,
      related_record_id TEXT,
      target_route TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_id, is_read, created_at);

    -- Increment 5: Sandbox Coordination Fee Payments (Rare / Limited-Availability Requests Only)
    CREATE TABLE IF NOT EXISTS payments (
      payment_id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      amount INTEGER NOT NULL CHECK(amount > 0),
      payment_method TEXT NOT NULL,
      transaction_id TEXT NOT NULL UNIQUE,
      payment_status TEXT NOT NULL CHECK(payment_status IN ('Pending', 'Successful', 'Failed')),
      failure_reason TEXT,
      payment_date TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_payments_request ON payments(request_id, payment_date);
    CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, payment_date);

    -- Increment 5: Verified Donation History Records
    CREATE TABLE IF NOT EXISTS donation_history (
      history_id TEXT PRIMARY KEY,
      donor_id TEXT NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
      request_id TEXT REFERENCES blood_requests(request_id) ON DELETE SET NULL,
      hospital_id TEXT NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
      blood_group TEXT NOT NULL CHECK(blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
      blood_component TEXT NOT NULL CHECK(blood_component IN ('Whole Blood', 'Packed Red Blood Cells (PRBC)', 'Platelets', 'Fresh Frozen Plasma (FFP)', 'Cryoprecipitate')) DEFAULT 'Whole Blood',
      units_donated INTEGER NOT NULL CHECK(units_donated >= 1 AND units_donated <= 10) DEFAULT 1,
      donation_date TEXT NOT NULL,
      donation_status TEXT NOT NULL CHECK(donation_status IN ('Completed', 'Verified')) DEFAULT 'Verified',
      remarks TEXT,
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_donation_history_donor ON donation_history(donor_id, donation_date);
    CREATE INDEX IF NOT EXISTS idx_donation_history_hospital ON donation_history(hospital_id, donation_date);
    CREATE INDEX IF NOT EXISTS idx_donation_history_request ON donation_history(request_id);

    -- Self-bootstrapping deployment configuration (auto-generated persistent secrets)
    CREATE TABLE IF NOT EXISTS portal_config (
      config_key TEXT PRIMARY KEY,
      config_value TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Safe migration for existing SQLite databases created prior to Increment 5
  const reqColumns = db.prepare(`PRAGMA table_info(blood_requests)`).all() as Array<{ name: string }>;
  const reqColNames = new Set(reqColumns.map((col) => col.name));
  if (!reqColNames.has('rare_reason')) {
    db.exec(`ALTER TABLE blood_requests ADD COLUMN rare_reason TEXT`);
  }
  if (!reqColNames.has('coordination_fee_amount')) {
    db.exec(`ALTER TABLE blood_requests ADD COLUMN coordination_fee_amount INTEGER NOT NULL DEFAULT 0`);
  }

  bootstrapAdminAccount();
  syncAllBloodReportFreshness();
  syncAllRequestPriorities();
}

/**
 * Retrieves or atomically generates a persistent cryptographic secret stored in SQLite
 * so fresh deployments work out-of-the-box without hardcoded fallback secrets.
 */
export function getOrCreatePortalSecret(configKey: string): string {
  db.exec(`
    CREATE TABLE IF NOT EXISTS portal_config (
      config_key TEXT PRIMARY KEY,
      config_value TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const existing = db
    .prepare('SELECT config_value FROM portal_config WHERE config_key = ? LIMIT 1')
    .get(configKey) as { config_value: string } | undefined;

  if (existing?.config_value) {
    return existing.config_value;
  }

  const generated = crypto.randomBytes(48).toString('hex');
  db.prepare(
    'INSERT OR IGNORE INTO portal_config (config_key, config_value, created_at) VALUES (?, ?, ?)',
  ).run(configKey, generated, new Date().toISOString());

  const confirmed = db
    .prepare('SELECT config_value FROM portal_config WHERE config_key = ? LIMIT 1')
    .get(configKey) as { config_value: string };

  return confirmed.config_value;
}

function bootstrapAdminAccount(): void {
  const existingAdmin = db
    .prepare(`SELECT user_id FROM users WHERE role = 'admin' LIMIT 1`)
    .get() as { user_id: string } | undefined;

  if (existingAdmin) {
    return;
  }

  const adminName = (process.env.ADMIN_NAME || 'Portal Administrator').trim();
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@bloodportal.local').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@2026!';
  const now = new Date().toISOString();
  const passwordHash = bcrypt.hashSync(adminPassword, 10);

  db.prepare(`
    INSERT INTO users (
      user_id, full_name, email, phone, address, location,
      password_hash, role, account_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'admin', 'active', ?, ?)
  `).run(
    `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    adminName,
    adminEmail,
    '+91 80000 00001',
    'Central Portal Administration Office',
    'Bengaluru',
    passwordHash,
    now,
    now,
  );
}

/**
 * Recomputes and persists `report_age` and `freshness_status` for all blood reports
 * based strictly on `blood_test_date`. Invoked on startup, on a periodic backend
 * schedule, on login, and whenever donor profiles are queried.
 */
export function syncAllBloodReportFreshness(donorId?: string): void {
  const rows = (
    donorId
      ? db
          .prepare('SELECT report_id, blood_test_date, report_age, freshness_status FROM blood_reports WHERE donor_id = ?')
          .all(donorId)
      : db
          .prepare('SELECT report_id, blood_test_date, report_age, freshness_status FROM blood_reports')
          .all()
  ) as Array<{
    report_id: string;
    blood_test_date: string;
    report_age: number;
    freshness_status: FreshnessStatus;
  }>;

  const updateStmt = db.prepare(
    'UPDATE blood_reports SET report_age = ?, freshness_status = ? WHERE report_id = ?',
  );

  for (const row of rows) {
    const evalResult = evaluateBloodReportFreshness(row.blood_test_date);
    if (
      evalResult.reportAge !== row.report_age ||
      evalResult.freshnessStatus !== row.freshness_status
    ) {
      updateStmt.run(evalResult.reportAge, evalResult.freshnessStatus, row.report_id);
    }
  }
}

export function toSafeUser(row: DbUserRow): SafeUser {
  return {
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    address: row.address,
    location: row.location,
    role: row.role,
    accountStatus: row.account_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toSafeDonor(row: DbDonorRow): SafeDonor {
  return {
    donorId: row.donor_id,
    userId: row.user_id,
    age: row.age,
    gender: row.gender,
    bloodGroup: row.blood_group,
    location: row.location,
    address: row.address,
    contactNumber: row.contact_number,
    lastDonationDate: row.last_donation_date,
    availability: row.availability,
    donorProfileStatus: row.donor_profile_status,
    additionalInfo: row.additional_info,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toSafeBloodReport(row: DbBloodReportRow): SafeBloodReport {
  const freshness = evaluateBloodReportFreshness(row.blood_test_date);
  return {
    reportId: row.report_id,
    donorId: row.donor_id,
    originalFileName: row.original_file_name,
    mimeType: row.mime_type,
    fileSize: row.file_size,
    bloodTestDate: row.blood_test_date,
    uploadDate: row.upload_date,
    reportAge: freshness.reportAge,
    freshnessStatus: freshness.freshnessStatus,
    noticeMessage: freshness.noticeMessage,
    excludedFromMatchingByAge: freshness.excludedFromMatchingByAge,
    hospitalVerificationStatus: row.hospital_verification_status,
    reviewedBy: row.reviewed_by,
    reviewDate: row.review_date,
    rejectionReason: row.rejection_reason,
    isLatest: row.is_latest === 1,
  };
}

export function syncAllRequestPriorities(): void {
  const rows = db
    .prepare('SELECT request_id, required_date, request_priority FROM blood_requests')
    .all() as Array<{
    request_id: string;
    required_date: string;
    request_priority: RequestPriority;
  }>;

  const updateStmt = db.prepare(
    'UPDATE blood_requests SET request_priority = ? WHERE request_id = ?',
  );

  for (const row of rows) {
    const calc = calculateDynamicRequestPriority(row.required_date);
    if (calc.requestPriority !== row.request_priority) {
      updateStmt.run(calc.requestPriority, row.request_id);
    }
  }
}

export function appendRequestStatusHistory(params: {
  requestId: string;
  previousStatus: string | null;
  newStatus: string;
  updatedBy: string;
  updatedByName: string;
  updatedByRole: string;
  remarks?: string | null;
  timestamp?: string;
}): SafeRequestStatusHistory {
  const historyId = `HST-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const ts = params.timestamp ?? new Date().toISOString();
  db.prepare(`
    INSERT INTO request_status_history (
      history_id, request_id, previous_status, new_status,
      updated_by, updated_by_name, updated_by_role, remarks, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    historyId,
    params.requestId,
    params.previousStatus,
    params.newStatus,
    params.updatedBy,
    params.updatedByName,
    params.updatedByRole,
    params.remarks ?? null,
    ts,
  );

  return {
    historyId,
    requestId: params.requestId,
    previousStatus: params.previousStatus,
    newStatus: params.newStatus,
    updatedBy: params.updatedBy,
    updatedByName: params.updatedByName,
    updatedByRole: params.updatedByRole,
    remarks: params.remarks ?? null,
    timestamp: ts,
  };
}

export function getRequestStatusHistory(requestId: string): SafeRequestStatusHistory[] {
  const rows = db
    .prepare(
      'SELECT * FROM request_status_history WHERE request_id = ? ORDER BY timestamp ASC, rowid ASC',
    )
    .all(requestId) as DbRequestStatusHistoryRow[];
  return rows.map(toSafeRequestStatusHistory);
}

export function toSafeHospital(row: DbHospitalRow): SafeHospital {
  return {
    hospitalId: row.hospital_id,
    userId: row.user_id,
    hospitalName: row.hospital_name,
    registrationNumber: row.registration_number,
    address: row.address,
    city: row.city,
    location: row.location,
    email: row.email,
    phone: row.phone,
    representativeName: row.representative_name,
    documentOriginalName: row.document_original_name,
    documentMimeType: row.document_mime_type,
    documentFileSize: row.document_file_size,
    hasSupportingDocument: Boolean(row.supporting_document_location),
    supportingDocumentOriginalName: row.supporting_document_original_name,
    supportingDocumentMimeType: row.supporting_document_mime_type,
    supportingDocumentFileSize: row.supporting_document_file_size,
    verificationStatus: row.verification_status,
    rejectionReason: row.rejection_reason,
    verifiedBy: row.verified_by,
    verificationDate: row.verification_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toSafeRequestStatusHistory(
  row: DbRequestStatusHistoryRow,
): SafeRequestStatusHistory {
  return {
    historyId: row.history_id,
    requestId: row.request_id,
    previousStatus: row.previous_status,
    newStatus: row.new_status,
    updatedBy: row.updated_by,
    updatedByName: row.updated_by_name,
    updatedByRole: row.updated_by_role,
    remarks: row.remarks,
    timestamp: row.timestamp,
  };
}

export function toSafeNotification(row: DbNotificationRow): SafeNotification {
  return {
    notificationId: row.notification_id,
    recipientId: row.recipient_id,
    title: row.title,
    message: row.message,
    notificationType: row.notification_type,
    relatedRecordId: row.related_record_id,
    targetRoute: row.target_route,
    isRead: row.is_read === 1,
    createdAt: row.created_at,
  };
}

export function createNotification(params: {
  recipientId: string;
  title: string;
  message: string;
  notificationType: string;
  relatedRecordId?: string | null;
  targetRoute: string;
}): SafeNotification {
  const notificationId = `NTF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO notifications (
      notification_id, recipient_id, title, message, notification_type,
      related_record_id, target_route, is_read, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    notificationId,
    params.recipientId,
    params.title,
    params.message,
    params.notificationType,
    params.relatedRecordId ?? null,
    params.targetRoute,
    createdAt,
  );

  return {
    notificationId,
    recipientId: params.recipientId,
    title: params.title,
    message: params.message,
    notificationType: params.notificationType,
    relatedRecordId: params.relatedRecordId ?? null,
    targetRoute: params.targetRoute,
    isRead: false,
    createdAt,
  };
}

export function createAdminNotifications(params: {
  title: string;
  message: string;
  notificationType: string;
  relatedRecordId?: string | null;
  targetRoute: string;
}): void {
  const admins = db
    .prepare(`SELECT user_id FROM users WHERE role = 'admin' AND account_status = 'active'`)
    .all() as Array<{ user_id: string }>;

  for (const admin of admins) {
    createNotification({
      recipientId: admin.user_id,
      title: params.title,
      message: params.message,
      notificationType: params.notificationType,
      relatedRecordId: params.relatedRecordId ?? null,
      targetRoute: params.targetRoute,
    });
  }
}

/**
 * Ensures donors with Renewal Reminder (15-20d) or Outdated (21+d) latest reports
 * receive a single deduplicated in-app notification for that report & freshness state.
 */
export function syncDonorFreshnessNotifications(userId: string): void {
  const donor = db
    .prepare('SELECT donor_id FROM donors WHERE user_id = ? LIMIT 1')
    .get(userId) as { donor_id: string } | undefined;
  if (!donor) return;

  syncAllBloodReportFreshness(donor.donor_id);
  const latestReport = db
    .prepare('SELECT * FROM blood_reports WHERE donor_id = ? AND is_latest = 1 LIMIT 1')
    .get(donor.donor_id) as DbBloodReportRow | undefined;
  if (!latestReport) return;

  const freshness = evaluateBloodReportFreshness(latestReport.blood_test_date);
  if (freshness.freshnessStatus !== 'Renewal Reminder' && freshness.freshnessStatus !== 'Outdated') {
    return;
  }

  const notifType =
    freshness.freshnessStatus === 'Outdated' ? 'report_outdated' : 'report_renewal_reminder';

  const alreadyExists = db
    .prepare(
      `SELECT notification_id FROM notifications
       WHERE recipient_id = ? AND notification_type = ? AND related_record_id = ?
       LIMIT 1`,
    )
    .get(userId, notifType, latestReport.report_id) as { notification_id: string } | undefined;

  if (!alreadyExists && freshness.noticeMessage) {
    createNotification({
      recipientId: userId,
      title:
        freshness.freshnessStatus === 'Outdated'
          ? 'Blood Report Outdated (21+ Days)'
          : 'Blood Report Renewal Reminder (15–20 Days)',
      message: freshness.noticeMessage,
      notificationType: notifType,
      relatedRecordId: latestReport.report_id,
      targetRoute: '/donor/reports',
    });
  }
}

export function getDonorResponsesForRequest(requestId: string): SafeDonorResponseSummary[] {
  const rows = db
    .prepare(
      `
      SELECT
        dr.*,
        d.blood_group AS donor_blood_group,
        d.location AS donor_location,
        d.contact_number AS donor_contact,
        d.last_donation_date AS donor_last_donation_date,
        u.full_name AS donor_name
      FROM donor_responses dr
      JOIN donors d ON d.donor_id = dr.donor_id
      JOIN users u ON u.user_id = d.user_id
      WHERE dr.request_id = ?
      ORDER BY
        CASE dr.response_status
          WHEN 'Accepted' THEN 1
          WHEN 'Notified' THEN 2
          ELSE 3
        END,
        dr.matching_score DESC,
        dr.notified_at DESC
    `,
    )
    .all(requestId) as Array<
    DbDonorResponseRow & {
      donor_blood_group: BloodGroup;
      donor_location: string;
      donor_contact: string;
      donor_last_donation_date: string | null;
      donor_name: string;
    }
  >;

  return rows.map((row) => {
    let parsedReasons: string[] = [];
    try {
      const parsed = JSON.parse(row.matching_reasons);
      if (Array.isArray(parsed)) parsedReasons = parsed.map(String);
    } catch {
      parsedReasons = [];
    }

    return {
      responseId: row.response_id,
      requestId: row.request_id,
      donorId: row.donor_id,
      donorName: row.donor_name,
      donorBloodGroup: row.donor_blood_group,
      donorLocation: row.donor_location,
      donorContact: row.donor_contact,
      donorLastDonationDate: row.donor_last_donation_date,
      matchingScore: row.matching_score,
      matchingReasons: parsedReasons,
      responseStatus: row.response_status,
      responseNote: row.response_note,
      notifiedAt: row.notified_at,
      responseDate: row.response_date,
    };
  });
}

export function toSafePayment(row: DbPaymentRow): SafePayment {
  return {
    paymentId: row.payment_id,
    requestId: row.request_id,
    userId: row.user_id,
    amount: row.amount,
    paymentMethod: row.payment_method,
    transactionId: row.transaction_id,
    paymentStatus: row.payment_status,
    failureReason: row.failure_reason,
    paymentDate: row.payment_date,
    updatedAt: row.updated_at,
  };
}

export function toSafeDonationHistory(row: DbDonationHistoryRow): SafeDonationHistory {
  return {
    historyId: row.history_id,
    donorId: row.donor_id,
    requestId: row.request_id,
    hospitalId: row.hospital_id,
    bloodGroup: row.blood_group,
    bloodComponent: row.blood_component,
    unitsDonated: row.units_donated,
    donationDate: row.donation_date,
    donationStatus: row.donation_status,
    remarks: row.remarks,
    recordedBy: row.recorded_by,
    createdAt: row.created_at,
  };
}

export function getLatestPaymentForRequest(requestId: string): SafePayment | null {
  const row = db
    .prepare(
      `SELECT * FROM payments WHERE request_id = ? ORDER BY payment_date DESC, rowid DESC LIMIT 1`,
    )
    .get(requestId) as DbPaymentRow | undefined;
  return row ? toSafePayment(row) : null;
}

export function toSafeBloodRequest(
  row: DbBloodRequestRow,
  includeHistory = false,
  includeDonorResponses = false,
): SafeBloodRequest {
  const priorityInfo = calculateDynamicRequestPriority(row.required_date);
  const countsRow = db
    .prepare(
      `
      SELECT
        COUNT(*) AS notified_count,
        SUM(CASE WHEN response_status = 'Accepted' THEN 1 ELSE 0 END) AS accepted_count,
        SUM(CASE WHEN response_status = 'Declined' THEN 1 ELSE 0 END) AS declined_count
      FROM donor_responses
      WHERE request_id = ?
    `,
    )
    .get(row.request_id) as {
    notified_count: number;
    accepted_count: number | null;
    declined_count: number | null;
  };

  return {
    requestId: row.request_id,
    requesterId: row.requester_id,
    hospitalId: row.hospital_id,
    hospitalName: row.hospital_name,
    hospitalLocation: row.hospital_location,
    isUnlistedHospital: row.is_unlisted_hospital === 1,
    patientReference: row.patient_reference,
    bloodGroup: row.blood_group,
    bloodComponent: row.blood_component,
    unitsRequired: row.units_required,
    requiredDate: row.required_date,
    daysRemaining: priorityInfo.daysRemaining,
    location: row.location,
    contactNumber: row.contact_number,
    additionalInfo: row.additional_info,
    requestPriority: priorityInfo.requestPriority,
    requestStatus: row.request_status,
    isRareOrLimited: row.is_rare_or_limited === 1,
    rareReason: row.rare_reason ?? null,
    coordinationFeeAmount: row.coordination_fee_amount ?? 0,
    latestPayment: getLatestPaymentForRequest(row.request_id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    donorMatchStats: {
      notifiedCount: countsRow.notified_count ?? 0,
      acceptedCount: countsRow.accepted_count ?? 0,
      declinedCount: countsRow.declined_count ?? 0,
    },
    ...(includeHistory ? { statusHistory: getRequestStatusHistory(row.request_id) } : {}),
    ...(includeDonorResponses ? { donorResponses: getDonorResponsesForRequest(row.request_id) } : {}),
  };
}
