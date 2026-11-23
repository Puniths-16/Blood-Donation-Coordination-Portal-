import crypto from 'crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import { requireAuth, requireRole } from '../auth.ts';
import {
  appendRequestStatusHistory,
  createNotification,
  db,
  syncAllBloodReportFreshness,
  syncAllRequestPriorities,
  toSafeBloodReport,
  toSafeBloodRequest,
  toSafeDonationHistory,
  toSafeDonor,
  type DbBloodReportRow,
  type DbBloodRequestRow,
  type DbDonationHistoryRow,
  type DbDonorResponseRow,
  type DbDonorRow,
  type DbHospitalRow,
} from '../db.ts';
import {
  evaluateBloodReportFreshness,
  isFutureDateOnly,
  isValidDateOnlyString,
} from '../services/domainRules.ts';
import {
  bloodReportUpload,
  deleteUploadedFileSafe,
  resolvePrivateBloodReportPath,
} from '../uploads.ts';
import { validateDonorRegisterInput, validateDonorUpdateInput } from '../validation.ts';

export const donorRouter = Router();

function handleReportUploadMiddleware(req: Request, res: Response, next: NextFunction): void {
  bloodReportUpload.single('bloodReport')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({
          error: 'Blood report file is too large. Maximum allowed size is 5 MB.',
          fieldErrors: { bloodReport: 'File size must not exceed 5 MB.' },
        });
        return;
      }
      res.status(400).json({
        error: err.message,
        fieldErrors: { bloodReport: err.message },
      });
      return;
    }
    const message = err instanceof Error ? err.message : 'Invalid file upload.';
    res.status(400).json({
      error: message,
      fieldErrors: { bloodReport: message },
    });
  });
}

function fetchDonorWithReports(userId: string) {
  const donorRow = db
    .prepare('SELECT * FROM donors WHERE user_id = ? LIMIT 1')
    .get(userId) as DbDonorRow | undefined;

  if (!donorRow) {
    return {
      isDonor: false,
      donor: null,
      latestReport: null,
      reports: [],
    };
  }

  syncAllBloodReportFreshness(donorRow.donor_id);

  const reportRows = db
    .prepare(
      'SELECT * FROM blood_reports WHERE donor_id = ? ORDER BY is_latest DESC, upload_date DESC',
    )
    .all(donorRow.donor_id) as DbBloodReportRow[];

  const reports = reportRows.map(toSafeBloodReport);
  const latestReport = reports.find((r) => r.isLatest) ?? reports[0] ?? null;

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

  return {
    isDonor: true,
    donor: toSafeDonor(donorRow),
    latestReport,
    reports,
    pendingInvitationsCount,
    donationsCount,
  };
}

/**
 * GET /api/donor/me
 * Returns the authenticated user's donor profile and blood report history.
 */
donorRouter.get('/me', requireAuth, (req, res) => {
  const data = fetchDonorWithReports(req.user!.userId);
  res.json(data);
});

/**
 * POST /api/donor/register
 * Enrolls an existing standard user as an optional voluntary donor on the same account.
 * Blood group, blood test date, and blood report upload are compulsory.
 */
donorRouter.post(
  '/register',
  requireAuth,
  requireRole('user'),
  handleReportUploadMiddleware,
  (req, res) => {
    const uploadedFile = req.file;

    const existing = db
      .prepare('SELECT donor_id FROM donors WHERE user_id = ? LIMIT 1')
      .get(req.user!.userId) as { donor_id: string } | undefined;

    if (existing) {
      deleteUploadedFileSafe(uploadedFile?.path);
      res.status(409).json({
        error: 'Your account already has an active donor profile.',
      });
      return;
    }

    const validation = validateDonorRegisterInput((req.body ?? {}) as Record<string, unknown>);
    const fieldErrors: Record<string, string> = { ...(validation.fieldErrors ?? {}) };

    if (!uploadedFile) {
      fieldErrors.bloodReport = 'Blood report document upload (PDF, JPEG, or PNG) is compulsory.';
    }

    if (!validation.ok || !validation.data || !uploadedFile) {
      deleteUploadedFileSafe(uploadedFile?.path);
      res.status(400).json({
        error: validation.error || 'Please review the highlighted donor registration fields.',
        fieldErrors,
      });
      return;
    }

    const input = validation.data;
    const freshness = evaluateBloodReportFreshness(input.bloodTestDate);
    const now = new Date().toISOString();
    const donorId = `DNR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const reportId = `RPT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const insertTx = db.transaction(() => {
      db.prepare(`
        INSERT INTO donors (
          donor_id, user_id, age, gender, blood_group, location, address,
          contact_number, last_donation_date, availability, donor_profile_status,
          additional_info, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
      `).run(
        donorId,
        req.user!.userId,
        input.age,
        input.gender,
        input.bloodGroup,
        input.location,
        input.address,
        input.contactNumber,
        input.lastDonationDate,
        input.availability,
        input.additionalInfo,
        now,
        now,
      );

      db.prepare(`
        INSERT INTO blood_reports (
          report_id, donor_id, file_location, original_file_name, mime_type,
          file_size, blood_test_date, upload_date, report_age, freshness_status,
          hospital_verification_status, is_latest
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Hospital Review', 1)
      `).run(
        reportId,
        donorId,
        uploadedFile.filename,
        uploadedFile.originalname,
        uploadedFile.mimetype,
        uploadedFile.size,
        input.bloodTestDate,
        now,
        freshness.reportAge,
        freshness.freshnessStatus,
      );
    });

    try {
      insertTx();
    } catch (err) {
      deleteUploadedFileSafe(uploadedFile.path);
      throw err;
    }

    const payload = fetchDonorWithReports(req.user!.userId);
    res.status(201).json({
      message:
        'Donor profile created and blood report uploaded securely. Your report is queued for hospital review.',
      ...payload,
    });
  },
);

/**
 * PUT /api/donor/profile
 * Updates donor details without affecting existing blood reports.
 */
donorRouter.put('/profile', requireAuth, requireRole('user'), (req, res) => {
  const donorRow = db
    .prepare('SELECT donor_id FROM donors WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as { donor_id: string } | undefined;

  if (!donorRow) {
    res.status(404).json({ error: 'Donor profile not found. Enroll as a donor first.' });
    return;
  }

  const validation = validateDonorUpdateInput((req.body ?? {}) as Record<string, unknown>);
  if (!validation.ok || !validation.data) {
    res.status(400).json({
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const input = validation.data;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE donors
    SET age = ?, gender = ?, blood_group = ?, location = ?, address = ?,
        contact_number = ?, last_donation_date = ?, availability = ?,
        donor_profile_status = ?, additional_info = ?, updated_at = ?
    WHERE donor_id = ?
  `).run(
    input.age,
    input.gender,
    input.bloodGroup,
    input.location,
    input.address,
    input.contactNumber,
    input.lastDonationDate,
    input.availability,
    input.donorProfileStatus,
    input.additionalInfo,
    now,
    donorRow.donor_id,
  );

  const payload = fetchDonorWithReports(req.user!.userId);
  res.json({
    message: 'Donor profile updated successfully.',
    ...payload,
  });
});

/**
 * PATCH /api/donor/availability
 * Toggles donor availability between 'available' and 'unavailable'.
 */
donorRouter.patch('/availability', requireAuth, requireRole('user'), (req, res) => {
  const availability =
    typeof req.body?.availability === 'string' ? req.body.availability.trim() : '';

  if (availability !== 'available' && availability !== 'unavailable') {
    res.status(400).json({ error: 'Availability must be either "available" or "unavailable".' });
    return;
  }

  const donorRow = db
    .prepare('SELECT donor_id FROM donors WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as { donor_id: string } | undefined;

  if (!donorRow) {
    res.status(404).json({ error: 'Donor profile not found.' });
    return;
  }

  db.prepare('UPDATE donors SET availability = ?, updated_at = ? WHERE donor_id = ?').run(
    availability,
    new Date().toISOString(),
    donorRow.donor_id,
  );

  const payload = fetchDonorWithReports(req.user!.userId);
  res.json({
    message:
      availability === 'available'
        ? 'Your donor availability is now set to Available.'
        : 'Your donor availability is now set to Not Available.',
    ...payload,
  });
});

/**
 * POST /api/donor/reports
 * Uploads a newly tested blood report without deleting previous reports.
 * Sets status to Pending Hospital Review and recalculates freshness from bloodTestDate.
 */
donorRouter.post(
  '/reports',
  requireAuth,
  requireRole('user'),
  handleReportUploadMiddleware,
  (req, res) => {
    const uploadedFile = req.file;
    const bloodTestDate =
      typeof req.body?.bloodTestDate === 'string' ? req.body.bloodTestDate.trim() : '';

    const donorRow = db
      .prepare('SELECT donor_id FROM donors WHERE user_id = ? LIMIT 1')
      .get(req.user!.userId) as { donor_id: string } | undefined;

    if (!donorRow) {
      deleteUploadedFileSafe(uploadedFile?.path);
      res.status(404).json({ error: 'Create a donor profile before uploading blood reports.' });
      return;
    }

    const fieldErrors: Record<string, string> = {};
    if (!bloodTestDate || !isValidDateOnlyString(bloodTestDate)) {
      fieldErrors.bloodTestDate = 'Enter the valid blood test date printed on the report.';
    } else if (isFutureDateOnly(bloodTestDate)) {
      fieldErrors.bloodTestDate = 'Blood test date cannot be in the future.';
    }
    if (!uploadedFile) {
      fieldErrors.bloodReport = 'Select a PDF, JPEG, or PNG blood report document to upload.';
    }

    if (Object.keys(fieldErrors).length > 0 || !uploadedFile) {
      deleteUploadedFileSafe(uploadedFile?.path);
      res.status(400).json({
        error: 'Please review the blood report upload fields.',
        fieldErrors,
      });
      return;
    }

    const freshness = evaluateBloodReportFreshness(bloodTestDate);
    const now = new Date().toISOString();
    const reportId = `RPT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const uploadTx = db.transaction(() => {
      // Preserve prior reports without deleting them
      db.prepare('UPDATE blood_reports SET is_latest = 0 WHERE donor_id = ?').run(donorRow.donor_id);

      db.prepare(`
        INSERT INTO blood_reports (
          report_id, donor_id, file_location, original_file_name, mime_type,
          file_size, blood_test_date, upload_date, report_age, freshness_status,
          hospital_verification_status, is_latest
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Hospital Review', 1)
      `).run(
        reportId,
        donorRow.donor_id,
        uploadedFile.filename,
        uploadedFile.originalname,
        uploadedFile.mimetype,
        uploadedFile.size,
        bloodTestDate,
        now,
        freshness.reportAge,
        freshness.freshnessStatus,
      );
    });

    try {
      uploadTx();
    } catch (err) {
      deleteUploadedFileSafe(uploadedFile.path);
      throw err;
    }

    const payload = fetchDonorWithReports(req.user!.userId);
    res.status(201).json({
      message:
        'New blood report uploaded securely. Previous reports have been archived and this report is awaiting hospital review.',
      ...payload,
    });
  },
);

/**
 * GET /api/donor/reports/:reportId/file
 * Serves a private blood report ONLY to its owning donor, an authorized admin,
 * or (from Increment 3+) an approved hospital reviewer. Never publicly exposed.
 */
donorRouter.get('/reports/:reportId/file', requireAuth, (req, res) => {
  const reportId = String(req.params.reportId || '').trim();

  const row = db
    .prepare(
      `
      SELECT br.*, d.user_id AS owner_user_id
      FROM blood_reports br
      JOIN donors d ON d.donor_id = br.donor_id
      WHERE br.report_id = ?
      LIMIT 1
    `,
    )
    .get(reportId) as (DbBloodReportRow & { owner_user_id: string }) | undefined;

  if (!row) {
    res.status(404).json({ error: 'Blood report document not found.' });
    return;
  }

  const requester = req.user!;
  const isOwner = row.owner_user_id === requester.userId;
  const isAdmin = requester.role === 'admin';
  let isVerifiedHospital = false;

  if (requester.role === 'hospital') {
    const hospitalRow = db
      .prepare('SELECT verification_status FROM hospitals WHERE user_id = ? LIMIT 1')
      .get(requester.userId) as { verification_status: string } | undefined;
    isVerifiedHospital = hospitalRow?.verification_status === 'Approved';
  }

  if (!isOwner && !isAdmin && !isVerifiedHospital) {
    res.status(403).json({
      error:
        requester.role === 'hospital'
          ? 'Only administrator-verified hospitals may view donor blood report documents.'
          : 'You are not authorized to access this blood report document.',
    });
    return;
  }

  const filePath = resolvePrivateBloodReportPath(row.file_location);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Stored document file could not be located on the server.' });
    return;
  }

  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${row.original_file_name.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
  );
  res.sendFile(filePath);
});

/**
 * GET /api/donor/invitations
 * Lists all blood request matching invitations dispatched to the authenticated donor.
 */
donorRouter.get('/invitations', requireAuth, requireRole('user'), (req, res) => {
  syncAllRequestPriorities();

  const donorRow = db
    .prepare('SELECT * FROM donors WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as DbDonorRow | undefined;

  if (!donorRow) {
    res.json({ isDonor: false, invitations: [] });
    return;
  }

  const rows = db
    .prepare(
      `
      SELECT
        dr.*,
        h.phone AS hospital_phone,
        h.address AS hospital_address,
        h.city AS hospital_city
      FROM donor_responses dr
      JOIN blood_requests br ON br.request_id = dr.request_id
      LEFT JOIN hospitals h ON h.hospital_id = br.hospital_id
      WHERE dr.donor_id = ?
      ORDER BY
        CASE dr.response_status
          WHEN 'Notified' THEN 1
          WHEN 'Accepted' THEN 2
          ELSE 3
        END,
        dr.notified_at DESC
    `,
    )
    .all(donorRow.donor_id) as Array<
    DbDonorResponseRow & {
      hospital_phone: string | null;
      hospital_address: string | null;
      hospital_city: string | null;
    }
  >;

  const reqStmt = db.prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1');

  const invitations = rows
    .map((row) => {
      const reqRow = reqStmt.get(row.request_id) as DbBloodRequestRow | undefined;
      if (!reqRow) return null;

      let reasons: string[] = [];
      try {
        const parsed = JSON.parse(row.matching_reasons);
        if (Array.isArray(parsed)) reasons = parsed.map(String);
      } catch {
        reasons = [];
      }

      return {
        responseId: row.response_id,
        requestId: row.request_id,
        donorId: row.donor_id,
        matchingScore: row.matching_score,
        matchingReasons: reasons,
        responseStatus: row.response_status,
        responseNote: row.response_note,
        notifiedAt: row.notified_at,
        responseDate: row.response_date,
        hospitalPhone: row.hospital_phone,
        hospitalAddress: row.hospital_address,
        request: toSafeBloodRequest(reqRow, true, false),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  res.json({ isDonor: true, invitations });
});

/**
 * PATCH /api/donor/invitations/:responseId/respond
 * Allows the matched donor to Accept or Decline a verified blood request invitation.
 * - Updates donor_responses status + timestamp
 * - On Accepted: transitions request to 'Donor Accepted', writes audit history, notifies Hospital & Requester
 * - On Declined: writes audit history, notifies Hospital so other ranked donors can be notified
 */
donorRouter.patch('/invitations/:responseId/respond', requireAuth, requireRole('user'), (req, res) => {
  const responseId = String(req.params.responseId || '').trim();
  const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim() : '';
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';

  if (decision !== 'Accepted' && decision !== 'Declined') {
    res.status(400).json({ error: 'Decision must be either "Accepted" or "Declined".' });
    return;
  }

  const donorRow = db
    .prepare('SELECT * FROM donors WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as DbDonorRow | undefined;

  if (!donorRow) {
    res.status(403).json({ error: 'You must have an active donor profile to respond to requests.' });
    return;
  }

  const existingResp = db
    .prepare('SELECT * FROM donor_responses WHERE response_id = ? LIMIT 1')
    .get(responseId) as DbDonorResponseRow | undefined;

  if (!existingResp) {
    res.status(404).json({ error: 'Matching invitation not found.' });
    return;
  }

  if (existingResp.donor_id !== donorRow.donor_id) {
    res.status(403).json({ error: 'You are not authorized to respond to this invitation.' });
    return;
  }

  const reqRow = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(existingResp.request_id) as DbBloodRequestRow | undefined;

  if (!reqRow) {
    res.status(404).json({ error: 'Associated blood request no longer exists.' });
    return;
  }

  if (['Completed', 'Cancelled', 'Rejected'].includes(reqRow.request_status)) {
    res.status(400).json({
      error: `This blood request is already ${reqRow.request_status.toLowerCase()} and no longer accepts responses.`,
    });
    return;
  }

  const hospitalRow = reqRow.hospital_id
    ? (db
        .prepare('SELECT * FROM hospitals WHERE hospital_id = ? LIMIT 1')
        .get(reqRow.hospital_id) as DbHospitalRow | undefined)
    : undefined;

  const now = new Date().toISOString();
  const nextRequestStatus =
    decision === 'Accepted' && ['Verified', 'Matching', 'No Matching Donors'].includes(reqRow.request_status)
      ? 'Donor Accepted'
      : reqRow.request_status;

  const respondTx = db.transaction(() => {
    db.prepare(`
      UPDATE donor_responses
      SET response_status = ?, response_note = ?, response_date = ?
      WHERE response_id = ?
    `).run(decision, note || null, now, responseId);

    if (nextRequestStatus !== reqRow.request_status) {
      db.prepare('UPDATE blood_requests SET request_status = ?, updated_at = ? WHERE request_id = ?').run(
        nextRequestStatus,
        now,
        reqRow.request_id,
      );
    }

    appendRequestStatusHistory({
      requestId: reqRow.request_id,
      previousStatus: reqRow.request_status,
      newStatus: nextRequestStatus,
      updatedBy: donorRow.donor_id,
      updatedByName: req.user!.fullName,
      updatedByRole: 'donor',
      remarks:
        decision === 'Accepted'
          ? `Voluntary donor ${req.user!.fullName} (${donorRow.blood_group}) accepted the coordination request.${note ? ` Note: ${note}` : ''}`
          : `Voluntary donor ${req.user!.fullName} (${donorRow.blood_group}) declined the coordination request.${note ? ` Note: ${note}` : ''}`,
      timestamp: now,
    });

    if (hospitalRow) {
      createNotification({
        recipientId: hospitalRow.user_id,
        title:
          decision === 'Accepted'
            ? `Donor Accepted Request ${reqRow.request_id}`
            : `Donor Declined Request ${reqRow.request_id}`,
        message:
          decision === 'Accepted'
            ? `${req.user!.fullName} (${donorRow.blood_group}, ${donorRow.location}) accepted your ${reqRow.blood_group} ${reqRow.blood_component} request. Contact: ${donorRow.contact_number}.`
            : `${req.user!.fullName} (${donorRow.blood_group}) declined request ${reqRow.request_id}. You may notify additional ranked donors.`,
        notificationType: decision === 'Accepted' ? 'donor_accepted' : 'donor_declined',
        relatedRecordId: reqRow.request_id,
        targetRoute: '/hospital/requests',
      });
    }

    if (decision === 'Accepted') {
      createNotification({
        recipientId: reqRow.requester_id,
        title: `Matched Donor Accepted (${reqRow.request_id})`,
        message: `A compatible voluntary donor (${donorRow.blood_group}) accepted your verified blood request at ${reqRow.hospital_name}. Coordinate next steps with the hospital blood bank desk.`,
        notificationType: 'donor_accepted',
        relatedRecordId: reqRow.request_id,
        targetRoute: '/requests',
      });
    }
  });

  respondTx();

  const updatedReq = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(reqRow.request_id) as DbBloodRequestRow;

  const updatedResp = db
    .prepare('SELECT * FROM donor_responses WHERE response_id = ? LIMIT 1')
    .get(responseId) as DbDonorResponseRow;

  let reasons: string[] = [];
  try {
    const parsed = JSON.parse(updatedResp.matching_reasons);
    if (Array.isArray(parsed)) reasons = parsed.map(String);
  } catch {
    reasons = [];
  }

  res.json({
    message:
      decision === 'Accepted'
        ? `Thank you for accepting request ${reqRow.request_id}. ${reqRow.hospital_name} and the requester have been notified.`
        : `You have declined request ${reqRow.request_id}. ${reqRow.hospital_name} has been notified.`,
    invitation: {
      responseId: updatedResp.response_id,
      requestId: updatedResp.request_id,
      donorId: updatedResp.donor_id,
      matchingScore: updatedResp.matching_score,
      matchingReasons: reasons,
      responseStatus: updatedResp.response_status,
      responseNote: updatedResp.response_note,
      notifiedAt: updatedResp.notified_at,
      responseDate: updatedResp.response_date,
      hospitalPhone: hospitalRow?.phone ?? null,
      hospitalAddress: hospitalRow?.address ?? null,
      request: toSafeBloodRequest(updatedReq, true, false),
    },
  });
});

/**
 * GET /api/donor/donations
 * Lists all hospital-verified voluntary donation records linked to the authenticated donor.
 */
donorRouter.get('/donations', requireAuth, requireRole('user'), (req, res) => {
  const donorRow = db
    .prepare('SELECT * FROM donors WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as DbDonorRow | undefined;

  if (!donorRow) {
    res.json({
      isDonor: false,
      donor: null,
      donations: [],
      summary: {
        totalDonations: 0,
        totalUnitsDonated: 0,
        latestDonationDate: null,
      },
    });
    return;
  }

  const rows = db
    .prepare(
      `
      SELECT
        dh.*,
        h.hospital_name,
        h.city AS hospital_city,
        br.patient_reference AS request_patient_reference
      FROM donation_history dh
      JOIN hospitals h ON h.hospital_id = dh.hospital_id
      LEFT JOIN blood_requests br ON br.request_id = dh.request_id
      WHERE dh.donor_id = ?
      ORDER BY dh.donation_date DESC, dh.created_at DESC
    `,
    )
    .all(donorRow.donor_id) as Array<
    DbDonationHistoryRow & {
      hospital_name: string;
      hospital_city: string;
      request_patient_reference: string | null;
    }
  >;

  const donations = rows.map((row) => ({
    ...toSafeDonationHistory(row),
    hospitalName: row.hospital_name,
    hospitalCity: row.hospital_city,
    patientReference: row.request_patient_reference,
  }));

  const totalUnitsDonated = donations.reduce((sum, item) => sum + item.unitsDonated, 0);
  const latestDonationDate = donations[0]?.donationDate ?? donorRow.last_donation_date ?? null;

  res.json({
    isDonor: true,
    donor: toSafeDonor(donorRow),
    donations,
    summary: {
      totalDonations: donations.length,
      totalUnitsDonated,
      latestDonationDate,
    },
  });
});
