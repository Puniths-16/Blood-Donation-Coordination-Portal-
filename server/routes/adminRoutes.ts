import { Router } from 'express';
import fs from 'fs';
import { requireAuth, requireRole } from '../auth.ts';
import {
  createNotification,
  db,
  syncAllBloodReportFreshness,
  syncAllRequestPriorities,
  toSafeBloodReport,
  toSafeBloodRequest,
  toSafeDonationHistory,
  toSafeDonor,
  toSafeHospital,
  toSafePayment,
  toSafeUser,
  type DbBloodReportRow,
  type DbBloodRequestRow,
  type DbDonationHistoryRow,
  type DbDonorRow,
  type DbHospitalRow,
  type DbPaymentRow,
  type DbUserRow,
} from '../db.ts';
import { BLOOD_GROUPS } from '../services/domainRules.ts';
import { resolvePrivateHospitalDocPath } from '../uploads.ts';

export const adminRouter = Router();

// Every route under /api/admin strictly requires an authenticated Admin account
adminRouter.use(requireAuth, requireRole('admin'));

/**
 * GET /api/admin/overview
 * Returns live database metrics across users, donors, hospitals, blood reports, and blood requests.
 */
adminRouter.get('/overview', (_req, res) => {
  syncAllBloodReportFreshness();
  syncAllRequestPriorities();

  const count = (sql: string): number => (db.prepare(sql).get() as { count: number }).count;

  const totalUsers = count(`SELECT COUNT(*) AS count FROM users WHERE role = 'user'`);
  const suspendedUsers = count(
    `SELECT COUNT(*) AS count FROM users WHERE role = 'user' AND account_status = 'suspended'`,
  );
  const totalDonors = count('SELECT COUNT(*) AS count FROM donors');
  const availableDonors = count(
    `SELECT COUNT(*) AS count FROM donors WHERE availability = 'available' AND donor_profile_status = 'active'`,
  );

  const pendingHospitals = count(
    `SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Pending Verification'`,
  );
  const approvedHospitals = count(
    `SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Approved'`,
  );
  const rejectedHospitals = count(
    `SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Rejected'`,
  );

  const totalRequests = count('SELECT COUNT(*) AS count FROM blood_requests');
  const awaitingVerificationRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE request_status = 'Hospital Verification'`,
  );
  const verifiedRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE request_status = 'Verified'`,
  );
  const pendingOnboardingRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE request_status = 'Pending Hospital Onboarding'`,
  );
  const criticalOrUrgentRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE request_priority IN ('Critical', 'Urgent') AND request_status NOT IN ('Completed', 'Cancelled', 'Rejected')`,
  );

  const recentReports = count(
    `SELECT COUNT(*) AS count FROM blood_reports WHERE is_latest = 1 AND freshness_status = 'Recent'`,
  );
  const reminderReports = count(
    `SELECT COUNT(*) AS count FROM blood_reports WHERE is_latest = 1 AND freshness_status = 'Renewal Reminder'`,
  );
  const outdatedReports = count(
    `SELECT COUNT(*) AS count FROM blood_reports WHERE is_latest = 1 AND freshness_status = 'Outdated'`,
  );
  const pendingReviewReports = count(
    `SELECT COUNT(*) AS count FROM blood_reports WHERE is_latest = 1 AND hospital_verification_status = 'Pending Hospital Review'`,
  );
  const pendingHospitalLeads = count(
    `SELECT COUNT(*) AS count FROM hospital_onboarding_requests WHERE status = 'Pending Admin Review'`,
  );

  const rareRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE is_rare_or_limited = 1`,
  );
  const completedRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE request_status = 'Completed'`,
  );
  const totalDonations = count('SELECT COUNT(*) AS count FROM donation_history');
  const successfulPaymentsCount = count(
    `SELECT COUNT(*) AS count FROM payments WHERE payment_status = 'Successful'`,
  );
  const totalSandboxFeeCollected =
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE payment_status = 'Successful'`,
        )
        .get() as { total: number }
    ).total ?? 0;

  const recentPendingHospitals = (
    db
      .prepare(
        `SELECT * FROM hospitals WHERE verification_status = 'Pending Verification' ORDER BY created_at ASC LIMIT 5`,
      )
      .all() as DbHospitalRow[]
  ).map(toSafeHospital);

  res.json({
    metrics: {
      totalUsers,
      suspendedUsers,
      totalDonors,
      availableDonors,
      pendingHospitals,
      approvedHospitals,
      rejectedHospitals,
      totalRequests,
      awaitingVerificationRequests,
      verifiedRequests,
      pendingOnboardingRequests,
      criticalOrUrgentRequests,
      recentReports,
      reminderReports,
      outdatedReports,
      pendingReviewReports,
      pendingHospitalLeads,
      rareRequests,
      completedRequests,
      totalDonations,
      successfulPaymentsCount,
      totalSandboxFeeCollected,
    },
    recentPendingHospitals,
  });
});

/**
 * GET /api/admin/hospitals
 * Returns all hospital applications ordered with Pending Verification first.
 */
adminRouter.get('/hospitals', (_req, res) => {
  const rows = db
    .prepare(
      `
      SELECT * FROM hospitals
      ORDER BY
        CASE verification_status
          WHEN 'Pending Verification' THEN 1
          WHEN 'Approved' THEN 2
          ELSE 3
        END,
        created_at DESC
    `,
    )
    .all() as DbHospitalRow[];

  res.json({ hospitals: rows.map(toSafeHospital) });
});

/**
 * PATCH /api/admin/hospitals/:hospitalId/verify
 * Approves or rejects a hospital registration application.
 * Rejection requires an explicit rejectionReason.
 */
adminRouter.patch('/hospitals/:hospitalId/verify', (req, res) => {
  const hospitalId = String(req.params.hospitalId || '').trim();
  const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim() : '';
  const rejectionReason =
    typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';

  if (decision !== 'Approved' && decision !== 'Rejected') {
    res.status(400).json({ error: 'Decision must be either "Approved" or "Rejected".' });
    return;
  }

  if (decision === 'Rejected' && rejectionReason.length < 5) {
    res.status(400).json({
      error: 'Please provide a clear rejection reason (at least 5 characters).',
      fieldErrors: { rejectionReason: 'Rejection reason must be at least 5 characters.' },
    });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM hospitals WHERE hospital_id = ? LIMIT 1')
    .get(hospitalId) as DbHospitalRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Hospital application not found.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE hospitals
    SET verification_status = ?,
        rejection_reason = ?,
        verified_by = ?,
        verification_date = ?,
        updated_at = ?
    WHERE hospital_id = ?
  `).run(
    decision,
    decision === 'Rejected' ? rejectionReason : null,
    req.user!.userId,
    now,
    now,
    hospitalId,
  );

  const updated = db
    .prepare('SELECT * FROM hospitals WHERE hospital_id = ? LIMIT 1')
    .get(hospitalId) as DbHospitalRow;

  createNotification({
    recipientId: updated.user_id,
    title:
      decision === 'Approved'
        ? 'Hospital Registration Approved'
        : 'Hospital Registration Rejected',
    message:
      decision === 'Approved'
        ? `Administrator approved ${updated.hospital_name}. Your Hospital Dashboard, assigned blood requests, and donor matching controls are now active.`
        : `Administrator rejected ${updated.hospital_name} registration: ${rejectionReason}`,
    notificationType: decision === 'Approved' ? 'hospital_approved' : 'hospital_rejected',
    relatedRecordId: hospitalId,
    targetRoute: '/dashboard',
  });

  res.json({
    message:
      decision === 'Approved'
        ? `${updated.hospital_name} has been approved and can now access the Hospital Dashboard.`
        : `${updated.hospital_name} registration has been rejected.`,
    hospital: toSafeHospital(updated),
  });
});

/**
 * GET /api/admin/hospitals/:hospitalId/document/:docType
 * Streams a hospital's private registration certificate or optional supporting document to Admin.
 */
adminRouter.get('/hospitals/:hospitalId/document/:docType', (req, res) => {
  const hospitalId = String(req.params.hospitalId || '').trim();
  const docType = String(req.params.docType || '').trim();

  if (docType !== 'registration' && docType !== 'supporting') {
    res.status(400).json({ error: 'Invalid document type requested.' });
    return;
  }

  const row = db
    .prepare('SELECT * FROM hospitals WHERE hospital_id = ? LIMIT 1')
    .get(hospitalId) as DbHospitalRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Hospital record not found.' });
    return;
  }

  const fileLoc =
    docType === 'registration' ? row.document_location : row.supporting_document_location;
  const origName =
    docType === 'registration'
      ? row.document_original_name
      : row.supporting_document_original_name;
  const mimeType =
    docType === 'registration' ? row.document_mime_type : row.supporting_document_mime_type;

  if (!fileLoc || !origName || !mimeType) {
    res.status(404).json({ error: 'Requested hospital document is not available.' });
    return;
  }

  const fullPath = resolvePrivateHospitalDocPath(fileLoc);
  if (!fullPath || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Stored document file could not be located on the server.' });
    return;
  }

  res.setHeader('Content-Type', mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${origName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
  );
  res.sendFile(fullPath);
});

/**
 * GET /api/admin/users
 * Lists all standard users with their linked donor profile & latest blood report status (if enrolled).
 */
adminRouter.get('/users', (_req, res) => {
  syncAllBloodReportFreshness();

  const userRows = db
    .prepare(`SELECT * FROM users WHERE role = 'user' ORDER BY created_at DESC`)
    .all() as DbUserRow[];

  const donorStmt = db.prepare('SELECT * FROM donors WHERE user_id = ? LIMIT 1');
  const reportStmt = db.prepare(
    'SELECT * FROM blood_reports WHERE donor_id = ? ORDER BY is_latest DESC, upload_date DESC LIMIT 1',
  );
  const reqCountStmt = db.prepare(
    'SELECT COUNT(*) AS count FROM blood_requests WHERE requester_id = ?',
  );

  const users = userRows.map((u) => {
    const safeUser = toSafeUser(u);
    const donorRow = donorStmt.get(u.user_id) as DbDonorRow | undefined;
    const latestReportRow = donorRow
      ? (reportStmt.get(donorRow.donor_id) as DbBloodReportRow | undefined)
      : undefined;
    const requestCount = (reqCountStmt.get(u.user_id) as { count: number }).count;

    return {
      ...safeUser,
      isDonor: Boolean(donorRow),
      donor: donorRow ? toSafeDonor(donorRow) : null,
      latestReport: latestReportRow ? toSafeBloodReport(latestReportRow) : null,
      requestCount,
    };
  });

  res.json({ users });
});

/**
 * PATCH /api/admin/users/:userId/status
 * Suspends or reactivates a standard user or hospital user account (cannot suspend admins).
 */
adminRouter.patch('/users/:userId/status', (req, res) => {
  const userId = String(req.params.userId || '').trim();
  const accountStatus =
    typeof req.body?.accountStatus === 'string' ? req.body.accountStatus.trim() : '';

  if (accountStatus !== 'active' && accountStatus !== 'suspended') {
    res.status(400).json({ error: 'Account status must be "active" or "suspended".' });
    return;
  }

  const target = db
    .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
    .get(userId) as DbUserRow | undefined;

  if (!target) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }

  if (target.role === 'admin') {
    res.status(403).json({ error: 'Administrator accounts cannot be suspended from this view.' });
    return;
  }

  db.prepare('UPDATE users SET account_status = ?, updated_at = ? WHERE user_id = ?').run(
    accountStatus,
    new Date().toISOString(),
    userId,
  );

  const updated = db
    .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
    .get(userId) as DbUserRow;

  res.json({
    message:
      accountStatus === 'suspended'
        ? `Account for ${updated.full_name} has been suspended.`
        : `Account for ${updated.full_name} has been reactivated.`,
    user: toSafeUser(updated),
  });
});

/**
 * GET /api/admin/requests
 * Lists all blood requests with live dynamic priority, requester info, and status history,
 * along with unlisted hospital onboarding leads submitted by requesters.
 */
adminRouter.get('/requests', (_req, res) => {
  syncAllRequestPriorities();

  const rows = db
    .prepare(
      `
      SELECT br.*, u.full_name AS requester_name, u.email AS requester_email
      FROM blood_requests br
      JOIN users u ON u.user_id = br.requester_id
      ORDER BY br.created_at DESC
    `,
    )
    .all() as Array<DbBloodRequestRow & { requester_name: string; requester_email: string }>;

  const requests = rows.map((row) => ({
    ...toSafeBloodRequest(row, true),
    requesterName: row.requester_name,
    requesterEmail: row.requester_email,
  }));

  const hospitalLeads = db
    .prepare(
      `
      SELECT hor.*, u.full_name AS submitted_by_name, u.email AS submitted_by_email
      FROM hospital_onboarding_requests hor
      JOIN users u ON u.user_id = hor.submitted_by
      ORDER BY hor.created_at DESC
    `,
    )
    .all() as Array<{
    lead_id: string;
    submitted_by: string;
    submitted_by_name: string;
    submitted_by_email: string;
    request_id: string | null;
    hospital_name: string;
    hospital_location: string;
    hospital_contact: string | null;
    status: string;
    created_at: string;
  }>;

  res.json({
    requests,
    hospitalLeads: hospitalLeads.map((l) => ({
      leadId: l.lead_id,
      requestId: l.request_id,
      hospitalName: l.hospital_name,
      hospitalLocation: l.hospital_location,
      hospitalContact: l.hospital_contact,
      status: l.status,
      submittedByName: l.submitted_by_name,
      submittedByEmail: l.submitted_by_email,
      createdAt: l.created_at,
    })),
  });
});

/**
 * GET /api/admin/analytics
 * Returns 100% real-database portal statistics, chart distributions,
 * sandbox payment audit ledger, and verified donation history records.
 */
adminRouter.get('/analytics', (_req, res) => {
  syncAllBloodReportFreshness();
  syncAllRequestPriorities();

  const count = (sql: string): number => (db.prepare(sql).get() as { count: number }).count;

  const totalUsers = count(`SELECT COUNT(*) AS count FROM users WHERE role = 'user'`);
  const totalDonors = count('SELECT COUNT(*) AS count FROM donors');
  const availableDonors = count(
    `SELECT COUNT(*) AS count FROM donors WHERE availability = 'available' AND donor_profile_status = 'active'`,
  );
  const approvedHospitals = count(
    `SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Approved'`,
  );
  const pendingHospitals = count(
    `SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Pending Verification'`,
  );
  const rejectedHospitals = count(
    `SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Rejected'`,
  );

  const totalRequests = count('SELECT COUNT(*) AS count FROM blood_requests');
  const rareRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE is_rare_or_limited = 1`,
  );
  const completedRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE request_status = 'Completed'`,
  );
  const activeRequests = count(
    `SELECT COUNT(*) AS count FROM blood_requests WHERE request_status NOT IN ('Completed', 'Cancelled', 'Rejected')`,
  );

  const totalDonations = count('SELECT COUNT(*) AS count FROM donation_history');
  const totalUnitsDonated =
    (
      db
        .prepare('SELECT COALESCE(SUM(units_donated), 0) AS total FROM donation_history')
        .get() as { total: number }
    ).total ?? 0;

  const successfulPaymentsCount = count(
    `SELECT COUNT(*) AS count FROM payments WHERE payment_status = 'Successful'`,
  );
  const pendingPaymentsCount = count(
    `SELECT COUNT(*) AS count FROM payments WHERE payment_status = 'Pending'`,
  );
  const failedPaymentsCount = count(
    `SELECT COUNT(*) AS count FROM payments WHERE payment_status = 'Failed'`,
  );
  const totalSandboxFeeCollected =
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE payment_status = 'Successful'`,
        )
        .get() as { total: number }
    ).total ?? 0;

  // 1. Blood Requests by Status
  const statusRows = db
    .prepare(
      `SELECT request_status AS label, COUNT(*) AS count FROM blood_requests GROUP BY request_status`,
    )
    .all() as Array<{ label: string; count: number }>;
  const statusMap = new Map(statusRows.map((r) => [r.label, r.count]));
  const orderedStatuses = [
    'Hospital Verification',
    'Verified',
    'Matching',
    'Donor Accepted',
    'Completed',
    'No Matching Donors',
    'Pending Hospital Onboarding',
    'Rejected',
    'Cancelled',
  ];
  const requestsByStatus = orderedStatuses.map((label) => ({
    label,
    count: statusMap.get(label) ?? 0,
  }));

  // 2. Blood Requests by Dynamic Priority
  const priorityRows = db
    .prepare(
      `SELECT request_priority AS label, COUNT(*) AS count FROM blood_requests GROUP BY request_priority`,
    )
    .all() as Array<{ label: string; count: number }>;
  const priorityMap = new Map(priorityRows.map((r) => [r.label, r.count]));
  const requestsByPriority = ['Critical', 'Urgent', 'Moderate', 'Normal', 'Past Due'].map(
    (label) => ({
      label,
      count: priorityMap.get(label) ?? 0,
    }),
  );

  // 3. Registered Donors by Blood Group
  const donorGroupRows = db
    .prepare(
      `
      SELECT
        blood_group,
        COUNT(*) AS total,
        SUM(CASE WHEN availability = 'available' AND donor_profile_status = 'active' THEN 1 ELSE 0 END) AS available
      FROM donors
      GROUP BY blood_group
    `,
    )
    .all() as Array<{ blood_group: string; total: number; available: number | null }>;
  const donorGroupMap = new Map(
    donorGroupRows.map((r) => [
      r.blood_group,
      { total: r.total, available: r.available ?? 0 },
    ]),
  );
  const donorsByBloodGroup = BLOOD_GROUPS.map((bloodGroup) => ({
    bloodGroup,
    total: donorGroupMap.get(bloodGroup)?.total ?? 0,
    available: donorGroupMap.get(bloodGroup)?.available ?? 0,
  }));

  // 4. Latest Blood Reports by Freshness Status
  const freshnessRows = db
    .prepare(
      `
      SELECT freshness_status AS label, COUNT(*) AS count
      FROM blood_reports
      WHERE is_latest = 1
      GROUP BY freshness_status
    `,
    )
    .all() as Array<{ label: string; count: number }>;
  const freshnessMap = new Map(freshnessRows.map((r) => [r.label, r.count]));
  const reportsByFreshness = ['Recent', 'Renewal Reminder', 'Outdated'].map((label) => ({
    label,
    count: freshnessMap.get(label) ?? 0,
  }));

  // 5. Recent Sandbox Payments Audit Ledger
  const paymentRows = db
    .prepare(
      `
      SELECT
        p.*,
        u.full_name AS requester_name,
        u.email AS requester_email,
        br.hospital_name AS request_hospital_name,
        br.blood_group AS request_blood_group,
        br.blood_component AS request_blood_component
      FROM payments p
      JOIN users u ON u.user_id = p.user_id
      JOIN blood_requests br ON br.request_id = p.request_id
      ORDER BY p.payment_date DESC, p.rowid DESC
      LIMIT 50
    `,
    )
    .all() as Array<
    DbPaymentRow & {
      requester_name: string;
      requester_email: string;
      request_hospital_name: string;
      request_blood_group: string;
      request_blood_component: string;
    }
  >;

  const recentPayments = paymentRows.map((row) => ({
    ...toSafePayment(row),
    requesterName: row.requester_name,
    requesterEmail: row.requester_email,
    hospitalName: row.request_hospital_name,
    bloodGroup: row.request_blood_group,
    bloodComponent: row.request_blood_component,
  }));

  // 6. Recent Verified Donation History Ledger
  const donationRows = db
    .prepare(
      `
      SELECT
        dh.*,
        u.full_name AS donor_name,
        u.email AS donor_email,
        h.hospital_name,
        h.city AS hospital_city
      FROM donation_history dh
      JOIN donors d ON d.donor_id = dh.donor_id
      JOIN users u ON u.user_id = d.user_id
      JOIN hospitals h ON h.hospital_id = dh.hospital_id
      ORDER BY dh.donation_date DESC, dh.created_at DESC
      LIMIT 50
    `,
    )
    .all() as Array<
    DbDonationHistoryRow & {
      donor_name: string;
      donor_email: string;
      hospital_name: string;
      hospital_city: string;
    }
  >;

  const recentDonations = donationRows.map((row) => ({
    ...toSafeDonationHistory(row),
    donorName: row.donor_name,
    donorEmail: row.donor_email,
    hospitalName: row.hospital_name,
    hospitalCity: row.hospital_city,
  }));

  res.json({
    generatedAt: new Date().toISOString(),
    summary: {
      totalUsers,
      totalDonors,
      availableDonors,
      approvedHospitals,
      pendingHospitals,
      rejectedHospitals,
      totalRequests,
      activeRequests,
      rareRequests,
      completedRequests,
      totalDonations,
      totalUnitsDonated,
      successfulPaymentsCount,
      pendingPaymentsCount,
      failedPaymentsCount,
      totalSandboxFeeCollected,
    },
    requestsByStatus,
    requestsByPriority,
    donorsByBloodGroup,
    reportsByFreshness,
    recentPayments,
    recentDonations,
  });
});
