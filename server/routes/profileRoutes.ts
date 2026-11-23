import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { requireAuth } from '../auth.ts';
import {
  db,
  syncAllBloodReportFreshness,
  toSafeBloodReport,
  toSafeDonor,
  toSafeUser,
  type DbBloodReportRow,
  type DbDonorRow,
  type DbUserRow,
} from '../db.ts';
import { validatePasswordChangeInput, validateProfileUpdateInput } from '../validation.ts';

export const profileRouter = Router();

function computeProfileCompleteness(user: {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  address: string;
}): number {
  const fields = [user.fullName, user.email, user.phone, user.location, user.address];
  const filled = fields.filter((value) => Boolean(value && value.trim().length > 0)).length;
  return Math.round((filled / fields.length) * 100);
}

/**
 * GET /api/profile
 * Returns the authenticated user's full profile and live Increment 1 & 2 account metrics.
 */
profileRouter.get('/', requireAuth, (req, res) => {
  const user = req.user!;
  const completeness = computeProfileCompleteness(user);

  const donorRow = db
    .prepare('SELECT * FROM donors WHERE user_id = ? LIMIT 1')
    .get(user.userId) as DbDonorRow | undefined;

  let donorSummary = null;
  if (donorRow) {
    syncAllBloodReportFreshness(donorRow.donor_id);
    const latestReportRow = db
      .prepare(
        'SELECT * FROM blood_reports WHERE donor_id = ? ORDER BY is_latest DESC, upload_date DESC LIMIT 1',
      )
      .get(donorRow.donor_id) as DbBloodReportRow | undefined;

    const pendingInvitationsCount = (
      db
        .prepare(
          `
          SELECT COUNT(*) AS count
          FROM donor_responses dr
          JOIN blood_requests br ON br.request_id = dr.request_id
          WHERE dr.donor_id = ?
            AND dr.response_status = 'Notified'
            AND br.request_status NOT IN ('Completed', 'Cancelled', 'Rejected')
        `,
        )
        .get(donorRow.donor_id) as { count: number }
    ).count;

    const donationsCount = (
      db
        .prepare('SELECT COUNT(*) AS count FROM donation_history WHERE donor_id = ?')
        .get(donorRow.donor_id) as { count: number }
    ).count;

    donorSummary = {
      donor: toSafeDonor(donorRow),
      latestReport: latestReportRow ? toSafeBloodReport(latestReportRow) : null,
      pendingInvitationsCount,
      donationsCount,
    };
  }

  const totalMyRequests = (
    db
      .prepare('SELECT COUNT(*) AS count FROM blood_requests WHERE requester_id = ?')
      .get(user.userId) as { count: number }
  ).count;

  const activeMyRequests = (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM blood_requests
         WHERE requester_id = ? AND request_status NOT IN ('Completed', 'Cancelled', 'Rejected')`,
      )
      .get(user.userId) as { count: number }
  ).count;

  let adminOverview:
    | {
        totalRegisteredUsers: number;
        totalAdmins: number;
        totalDonors: number;
        totalBloodRequests: number;
        outdatedReports: number;
        pendingHospitalLeads: number;
        pendingHospitals: number;
        approvedHospitals: number;
        rejectedHospitals: number;
      }
    | undefined;

  if (user.role === 'admin') {
    syncAllBloodReportFreshness();
    const userCount = (
      db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'user'`).get() as {
        count: number;
      }
    ).count;
    const adminCount = (
      db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'admin'`).get() as {
        count: number;
      }
    ).count;
    const donorCount = (
      db.prepare('SELECT COUNT(*) AS count FROM donors').get() as { count: number }
    ).count;
    const requestCount = (
      db.prepare('SELECT COUNT(*) AS count FROM blood_requests').get() as { count: number }
    ).count;
    const outdatedCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM blood_reports WHERE is_latest = 1 AND freshness_status = 'Outdated'`,
        )
        .get() as { count: number }
    ).count;
    const leadCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM hospital_onboarding_requests WHERE status = 'Pending Admin Review'`,
        )
        .get() as { count: number }
    ).count;
    const pendingHospitals = (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Pending Verification'`,
        )
        .get() as { count: number }
    ).count;
    const approvedHospitals = (
      db
        .prepare(`SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Approved'`)
        .get() as { count: number }
    ).count;
    const rejectedHospitals = (
      db
        .prepare(`SELECT COUNT(*) AS count FROM hospitals WHERE verification_status = 'Rejected'`)
        .get() as { count: number }
    ).count;

    adminOverview = {
      totalRegisteredUsers: userCount,
      totalAdmins: adminCount,
      totalDonors: donorCount,
      totalBloodRequests: requestCount,
      outdatedReports: outdatedCount,
      pendingHospitalLeads: leadCount,
      pendingHospitals,
      approvedHospitals,
      rejectedHospitals,
    };
  }

  res.json({
    user,
    summary: {
      profileCompleteness: completeness,
      accountStatus: user.accountStatus,
      memberSince: user.createdAt,
      lastUpdated: user.updatedAt,
      isDonor: Boolean(donorRow),
      donorSummary,
      myRequestsCount: totalMyRequests,
      activeRequestsCount: activeMyRequests,
      ...(adminOverview ? { adminOverview } : {}),
    },
  });
});

/**
 * PUT /api/profile
 * Updates the authenticated user's own personal details.
 */
profileRouter.put('/', requireAuth, (req, res) => {
  const validation = validateProfileUpdateInput((req.body ?? {}) as Record<string, unknown>);
  if (!validation.ok || !validation.data) {
    res.status(400).json({
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const { fullName, phone, location, address } = validation.data;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE users
    SET full_name = ?, phone = ?, location = ?, address = ?, updated_at = ?
    WHERE user_id = ?
  `).run(fullName, phone, location, address, now, req.user!.userId);

  const updatedRow = db
    .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as DbUserRow;

  const safeUser = toSafeUser(updatedRow);

  res.json({
    message: 'Profile details updated successfully.',
    user: safeUser,
    summary: {
      profileCompleteness: computeProfileCompleteness(safeUser),
      accountStatus: safeUser.accountStatus,
      memberSince: safeUser.createdAt,
      lastUpdated: safeUser.updatedAt,
    },
  });
});

/**
 * PUT /api/profile/password
 * Changes the authenticated user's password after verifying the current password.
 */
profileRouter.put('/password', requireAuth, (req, res) => {
  const validation = validatePasswordChangeInput((req.body ?? {}) as Record<string, unknown>);
  if (!validation.ok || !validation.data) {
    res.status(400).json({
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const { currentPassword, newPassword } = validation.data;

  const row = db
    .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as DbUserRow | undefined;

  if (!row || !bcrypt.compareSync(currentPassword, row.password_hash)) {
    res.status(400).json({
      error: 'Current password is incorrect.',
      fieldErrors: { currentPassword: 'The current password you entered is incorrect.' },
    });
    return;
  }

  const nextHash = bcrypt.hashSync(newPassword, 10);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE users
    SET password_hash = ?, updated_at = ?
    WHERE user_id = ?
  `).run(nextHash, now, row.user_id);

  res.json({ message: 'Password updated successfully.' });
});
