import crypto from 'crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import { requireAuth, requireRole } from '../auth.ts';
import {
  appendRequestStatusHistory,
  createNotification,
  db,
  getDonorResponsesForRequest,
  syncAllBloodReportFreshness,
  syncAllRequestPriorities,
  toSafeBloodReport,
  toSafeBloodRequest,
  toSafeDonationHistory,
  toSafeHospital,
  type DbBloodReportRow,
  type DbBloodRequestRow,
  type DbDonationHistoryRow,
  type DbDonorRow,
  type DbHospitalRow,
} from '../db.ts';
import {
  BLOOD_COMPONENTS,
  isFutureDateOnly,
  isValidDateOnlyString,
  type BloodComponent,
} from '../services/domainRules.ts';
import { runDonorMatchingEngine } from '../services/matchingEngine.ts';
import { resolvePrivateHospitalDocPath } from '../uploads.ts';

declare global {
  namespace Express {
    interface Request {
      hospital?: DbHospitalRow;
    }
  }
}

export const hospitalRouter = Router();

// All routes under /api/hospital require an authenticated Hospital role
hospitalRouter.use(requireAuth, requireRole('hospital'));

/**
 * Middleware: Enforces that ONLY Admin-Approved hospitals can access Hospital Dashboard operations.
 * Pending or Rejected hospitals receive 403 Forbidden with clear status messaging.
 */
function requireVerifiedHospital(req: Request, res: Response, next: NextFunction): void {
  const hospitalRow = db
    .prepare('SELECT * FROM hospitals WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as DbHospitalRow | undefined;

  if (!hospitalRow) {
    res.status(404).json({ error: 'Hospital profile record not found.' });
    return;
  }

  if (hospitalRow.verification_status === 'Pending Verification') {
    res.status(403).json({
      error:
        'Your hospital account is pending administrator verification. Hospital Dashboard actions unlock once approved.',
      verificationStatus: hospitalRow.verification_status,
    });
    return;
  }

  if (hospitalRow.verification_status === 'Rejected') {
    res.status(403).json({
      error: hospitalRow.rejection_reason
        ? `Your hospital registration was rejected: ${hospitalRow.rejection_reason}`
        : 'Your hospital registration was rejected by the portal administrator.',
      verificationStatus: hospitalRow.verification_status,
      rejectionReason: hospitalRow.rejection_reason,
    });
    return;
  }

  req.hospital = hospitalRow;
  next();
}

/**
 * GET /api/hospital/me
 * Available to ANY logged-in hospital (Pending, Approved, or Rejected) so the portal
 * can display accurate application status and block unverified hospitals cleanly.
 */
hospitalRouter.get('/me', (req, res) => {
  const row = db
    .prepare('SELECT * FROM hospitals WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as DbHospitalRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Hospital record not found.' });
    return;
  }

  res.json({ hospital: toSafeHospital(row) });
});

/**
 * GET /api/hospital/documents/:docType
 * Allows the hospital account itself to preview its own uploaded certificate or supporting file.
 */
hospitalRouter.get('/documents/:docType', (req, res) => {
  const docType = String(req.params.docType || '').trim();
  if (docType !== 'registration' && docType !== 'supporting') {
    res.status(400).json({ error: 'Invalid document type requested.' });
    return;
  }

  const row = db
    .prepare('SELECT * FROM hospitals WHERE user_id = ? LIMIT 1')
    .get(req.user!.userId) as DbHospitalRow | undefined;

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
    res.status(404).json({ error: 'Requested document is not available.' });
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
 * GET /api/hospital/dashboard
 * Live operational overview strictly scoped to THIS verified hospital's assigned requests
 * plus donor blood reports awaiting clinical review.
 */
hospitalRouter.get('/dashboard', requireVerifiedHospital, (req, res) => {
  syncAllBloodReportFreshness();
  syncAllRequestPriorities();

  const hospital = req.hospital!;

  const assignedRows = db
    .prepare('SELECT * FROM blood_requests WHERE hospital_id = ? ORDER BY created_at DESC')
    .all(hospital.hospital_id) as DbBloodRequestRow[];

  const assignedRequests = assignedRows.map((r) => toSafeBloodRequest(r, true));

  const awaitingVerification = assignedRequests.filter(
    (r) => r.requestStatus === 'Hospital Verification' || r.requestStatus === 'Created',
  ).length;
  const verifiedCount = assignedRequests.filter((r) => r.requestStatus === 'Verified').length;
  const matchingCount = assignedRequests.filter(
    (r) => r.requestStatus === 'Matching' || r.requestStatus === 'No Matching Donors',
  ).length;
  const donorAcceptedCount = assignedRequests.filter(
    (r) => r.requestStatus === 'Donor Accepted',
  ).length;
  const completedCount = assignedRequests.filter((r) => r.requestStatus === 'Completed').length;
  const rejectedCount = assignedRequests.filter((r) => r.requestStatus === 'Rejected').length;
  const criticalUrgentCount = assignedRequests.filter(
    (r) =>
      (r.requestPriority === 'Critical' || r.requestPriority === 'Urgent') &&
      !['Completed', 'Cancelled', 'Rejected'].includes(r.requestStatus),
  ).length;

  const pendingReportsCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM blood_reports WHERE is_latest = 1 AND hospital_verification_status = 'Pending Hospital Review'`,
      )
      .get() as { count: number }
  ).count;

  const priorityRank: Record<string, number> = {
    Critical: 1,
    Urgent: 2,
    Moderate: 3,
    Normal: 4,
    'Past Due': 5,
  };

  const priorityQueue = assignedRequests
    .filter((r) =>
      ['Hospital Verification', 'Created', 'Verified', 'Matching', 'Donor Accepted'].includes(
        r.requestStatus,
      ),
    )
    .sort((a, b) => (priorityRank[a.requestPriority] ?? 9) - (priorityRank[b.requestPriority] ?? 9))
    .slice(0, 6);

  const rareRequestsCount = assignedRequests.filter((r) => r.isRareOrLimited).length;
  const recordedDonationsCount = (
    db
      .prepare('SELECT COUNT(*) AS count FROM donation_history WHERE hospital_id = ?')
      .get(hospital.hospital_id) as { count: number }
  ).count;

  res.json({
    hospital: toSafeHospital(hospital),
    metrics: {
      totalAssignedRequests: assignedRequests.length,
      awaitingVerification,
      verifiedCount,
      matchingCount,
      donorAcceptedCount,
      completedCount,
      rejectedCount,
      criticalUrgentCount,
      pendingReportsCount,
      rareRequestsCount,
      recordedDonationsCount,
    },
    priorityQueue,
  });
});

/**
 * GET /api/hospital/requests
 * Returns ONLY blood requests assigned to THIS verified hospital.
 */
hospitalRouter.get('/requests', requireVerifiedHospital, (req, res) => {
  syncAllRequestPriorities();
  const hospital = req.hospital!;

  const rows = db
    .prepare(
      `
      SELECT br.*, u.full_name AS requester_name, u.email AS requester_email
      FROM blood_requests br
      JOIN users u ON u.user_id = br.requester_id
      WHERE br.hospital_id = ?
      ORDER BY br.created_at DESC
    `,
    )
    .all(hospital.hospital_id) as Array<
    DbBloodRequestRow & { requester_name: string; requester_email: string }
  >;

  const priorityRank: Record<string, number> = {
    Critical: 1,
    Urgent: 2,
    Moderate: 3,
    Normal: 4,
    'Past Due': 5,
  };

  const requests = rows
    .map((row) => ({
      ...toSafeBloodRequest(row, true, true),
      requesterName: row.requester_name,
      requesterEmail: row.requester_email,
    }))
    .sort((a, b) => {
      const statusOrder = (st: string) => {
        if (st === 'Hospital Verification' || st === 'Created') return 0;
        if (st === 'Donor Accepted') return 1;
        if (st === 'Verified' || st === 'Matching' || st === 'No Matching Donors') return 2;
        return 3;
      };
      const diff = statusOrder(a.requestStatus) - statusOrder(b.requestStatus);
      if (diff !== 0) return diff;
      return (priorityRank[a.requestPriority] ?? 9) - (priorityRank[b.requestPriority] ?? 9);
    });

  res.json({ requests });
});

/**
 * PATCH /api/hospital/requests/:requestId/verify
 * Allows a verified hospital to Verify or Reject ONLY a blood request assigned to their facility.
 * Records a timestamped entry in `request_status_history`.
 */
hospitalRouter.patch('/requests/:requestId/verify', requireVerifiedHospital, (req, res) => {
  const hospital = req.hospital!;
  const requestId = String(req.params.requestId || '').trim();
  const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim() : '';
  const remarks = typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : '';

  if (decision !== 'Verified' && decision !== 'Rejected') {
    res.status(400).json({ error: 'Decision must be either "Verified" or "Rejected".' });
    return;
  }

  if (decision === 'Rejected' && remarks.length < 5) {
    res.status(400).json({
      error: 'Please enter a clear rejection reason (at least 5 characters).',
      fieldErrors: { remarks: 'Rejection reason must be at least 5 characters.' },
    });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Blood request not found.' });
    return;
  }

  // Strict Hospital Isolation Gate: cannot verify/reject another hospital's request
  if (existing.hospital_id !== hospital.hospital_id) {
    res.status(403).json({
      error: 'Access denied. Hospitals can only review blood requests assigned to their own facility.',
    });
    return;
  }

  if (existing.request_status === 'Cancelled' || existing.request_status === 'Completed') {
    res.status(400).json({
      error: `This blood request is already ${existing.request_status.toLowerCase()} and cannot be modified.`,
    });
    return;
  }

  const now = new Date().toISOString();
  const verifyTx = db.transaction(() => {
    db.prepare(
      'UPDATE blood_requests SET request_status = ?, updated_at = ? WHERE request_id = ?',
    ).run(decision, now, requestId);

    appendRequestStatusHistory({
      requestId,
      previousStatus: existing.request_status,
      newStatus: decision,
      updatedBy: hospital.hospital_id,
      updatedByName: hospital.hospital_name,
      updatedByRole: 'hospital',
      remarks:
        remarks ||
        (decision === 'Verified'
          ? `Blood request verified by ${hospital.hospital_name}. Ready for donor matching.`
          : 'Rejected by assigned hospital.'),
      timestamp: now,
    });

    createNotification({
      recipientId: existing.requester_id,
      title:
        decision === 'Verified'
          ? `Blood Request ${requestId} Verified`
          : `Blood Request ${requestId} Rejected`,
      message:
        decision === 'Verified'
          ? `${hospital.hospital_name} verified your ${existing.blood_group} ${existing.blood_component} request. Donor matching can now begin.`
          : `${hospital.hospital_name} rejected your request: ${remarks}`,
      notificationType: decision === 'Verified' ? 'request_verified' : 'request_rejected',
      relatedRecordId: requestId,
      targetRoute: '/requests',
    });
  });

  verifyTx();

  const updatedRow = db
    .prepare(
      `
      SELECT br.*, u.full_name AS requester_name, u.email AS requester_email
      FROM blood_requests br
      JOIN users u ON u.user_id = br.requester_id
      WHERE br.request_id = ?
      LIMIT 1
    `,
    )
    .get(requestId) as DbBloodRequestRow & { requester_name: string; requester_email: string };

  res.json({
    message:
      decision === 'Verified'
        ? `Blood request ${requestId} has been verified by ${hospital.hospital_name}. You can now run donor matching.`
        : `Blood request ${requestId} has been rejected.`,
    request: {
      ...toSafeBloodRequest(updatedRow, true, true),
      requesterName: updatedRow.requester_name,
      requesterEmail: updatedRow.requester_email,
    },
  });
});

/**
 * GET /api/hospital/requests/:requestId/matches
 * Runs the rule-based Donor Matching Engine strictly for a verified blood request
 * assigned to THIS verified hospital.
 */
hospitalRouter.get('/requests/:requestId/matches', requireVerifiedHospital, (req, res) => {
  syncAllBloodReportFreshness();
  syncAllRequestPriorities();

  const hospital = req.hospital!;
  const requestId = String(req.params.requestId || '').trim();

  const existing = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Blood request not found.' });
    return;
  }

  if (existing.hospital_id !== hospital.hospital_id) {
    res.status(403).json({
      error: 'Access denied. Hospitals can only match donors for requests assigned to their facility.',
    });
    return;
  }

  const allowedStatuses = ['Verified', 'Matching', 'Donor Accepted', 'No Matching Donors', 'Completed'];
  if (!allowedStatuses.includes(existing.request_status)) {
    res.status(400).json({
      error: `Donor matching is only available after the hospital verifies this request (current status: ${existing.request_status}).`,
    });
    return;
  }

  const matchResult = runDonorMatchingEngine(existing, hospital);
  const existingResponses = getDonorResponsesForRequest(requestId);

  res.json({
    request: toSafeBloodRequest(existing, true, true),
    compatibleBloodGroups: matchResult.compatibleBloodGroups,
    matchedDonors: matchResult.matchedDonors,
    existingResponses,
    exclusionSummary: matchResult.exclusionSummary,
  });
});

/**
 * POST /api/hospital/requests/:requestId/notify-donors
 * Dispatches in-app matching invitations to eligible ranked donors and updates request status
 * to 'Matching' (or 'No Matching Donors' if zero eligible donors exist).
 */
hospitalRouter.post('/requests/:requestId/notify-donors', requireVerifiedHospital, (req, res) => {
  syncAllBloodReportFreshness();
  syncAllRequestPriorities();

  const hospital = req.hospital!;
  const requestId = String(req.params.requestId || '').trim();
  const requestedDonorIds: string[] = Array.isArray(req.body?.donorIds)
    ? (req.body.donorIds as unknown[]).filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0,
      )
    : [];

  const existing = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Blood request not found.' });
    return;
  }

  if (existing.hospital_id !== hospital.hospital_id) {
    res.status(403).json({
      error: 'Access denied. Hospitals can only notify donors for their own assigned requests.',
    });
    return;
  }

  const allowedStatuses = ['Verified', 'Matching', 'Donor Accepted', 'No Matching Donors'];
  if (!allowedStatuses.includes(existing.request_status)) {
    res.status(400).json({
      error: `Cannot dispatch donor notifications while request status is "${existing.request_status}".`,
    });
    return;
  }

  // Always re-run the server-side matching engine so mandatory eligibility rules can never be bypassed
  const matchResult = runDonorMatchingEngine(existing, hospital);
  const eligibleMap = new Map(matchResult.matchedDonors.map((d) => [d.donorId, d]));

  const targets =
    requestedDonorIds.length > 0
      ? requestedDonorIds
          .map((id) => eligibleMap.get(id))
          .filter((d): d is (typeof matchResult.matchedDonors)[number] => Boolean(d))
      : matchResult.matchedDonors;

  const newlyTargetable = targets.filter((d) => d.existingResponseStatus === null);
  const now = new Date().toISOString();

  if (matchResult.matchedDonors.length === 0) {
    const noMatchTx = db.transaction(() => {
      if (existing.request_status !== 'No Matching Donors') {
        db.prepare(
          'UPDATE blood_requests SET request_status = ?, updated_at = ? WHERE request_id = ?',
        ).run('No Matching Donors', now, requestId);

        appendRequestStatusHistory({
          requestId,
          previousStatus: existing.request_status,
          newStatus: 'No Matching Donors',
          updatedBy: hospital.hospital_id,
          updatedByName: hospital.hospital_name,
          updatedByRole: 'hospital',
          remarks:
            'Matching run completed: no eligible donors currently meet blood compatibility, availability, and 14-day approved report criteria.',
          timestamp: now,
        });

        createNotification({
          recipientId: existing.requester_id,
          title: `No Matching Donors Found (${requestId})`,
          message: `${hospital.hospital_name} ran donor matching for your ${existing.blood_group} ${existing.blood_component} request, but no eligible donors met all criteria yet.`,
          notificationType: 'no_matching_donors',
          relatedRecordId: requestId,
          targetRoute: '/requests',
        });
      }
    });
    noMatchTx();

    const updatedRow = db
      .prepare(
        `
        SELECT br.*, u.full_name AS requester_name, u.email AS requester_email
        FROM blood_requests br
        JOIN users u ON u.user_id = br.requester_id
        WHERE br.request_id = ?
        LIMIT 1
      `,
      )
      .get(requestId) as DbBloodRequestRow & { requester_name: string; requester_email: string };

    res.json({
      message:
        'No eligible donors currently satisfy all mandatory filters (compatibility, availability, and hospital-approved report within 14 days). Request status updated to No Matching Donors.',
      notifiedCount: 0,
      request: {
        ...toSafeBloodRequest(updatedRow, true, true),
        requesterName: updatedRow.requester_name,
        requesterEmail: updatedRow.requester_email,
      },
    });
    return;
  }

  if (newlyTargetable.length === 0) {
    res.status(400).json({
      error:
        requestedDonorIds.length > 0
          ? 'All selected donors have already been notified or are no longer eligible under current matching rules.'
          : 'All currently eligible matched donors have already been notified for this request.',
    });
    return;
  }

  const nextStatus = existing.request_status === 'Donor Accepted' ? 'Donor Accepted' : 'Matching';

  const notifyTx = db.transaction(() => {
    const insertResp = db.prepare(`
      INSERT INTO donor_responses (
        response_id, request_id, donor_id, matching_score, matching_reasons,
        response_status, response_note, notified_at, response_date
      ) VALUES (?, ?, ?, ?, ?, 'Notified', NULL, ?, NULL)
    `);

    for (const donor of newlyTargetable) {
      const responseId = `RSP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      insertResp.run(
        responseId,
        requestId,
        donor.donorId,
        donor.matchingScore,
        JSON.stringify(donor.matchingReasons),
        now,
      );

      createNotification({
        recipientId: donor.userId,
        title: `Matched Blood Request · ${existing.blood_group} ${existing.blood_component}`,
        message: `${hospital.hospital_name} (${hospital.city}) needs ${existing.units_required} unit(s) of ${existing.blood_group} ${existing.blood_component} by ${existing.required_date}. Your match score is ${donor.matchingScore}/100. Open Matching Requests to Accept or Decline.`,
        notificationType: 'donor_matched',
        relatedRecordId: requestId,
        targetRoute: '/donor/invitations',
      });
    }

    db.prepare(
      'UPDATE blood_requests SET request_status = ?, updated_at = ? WHERE request_id = ?',
    ).run(nextStatus, now, requestId);

    appendRequestStatusHistory({
      requestId,
      previousStatus: existing.request_status,
      newStatus: nextStatus,
      updatedBy: hospital.hospital_id,
      updatedByName: hospital.hospital_name,
      updatedByRole: 'hospital',
      remarks: `${hospital.hospital_name} notified ${newlyTargetable.length} ranked compatible donor(s) via the matching engine.`,
      timestamp: now,
    });

    createNotification({
      recipientId: existing.requester_id,
      title: `Donor Matching Started (${requestId})`,
      message: `${hospital.hospital_name} notified ${newlyTargetable.length} eligible compatible donor(s) for your ${existing.blood_group} ${existing.blood_component} request.`,
      notificationType: 'matching_started',
      relatedRecordId: requestId,
      targetRoute: '/requests',
    });
  });

  notifyTx();

  const updatedRow = db
    .prepare(
      `
      SELECT br.*, u.full_name AS requester_name, u.email AS requester_email
      FROM blood_requests br
      JOIN users u ON u.user_id = br.requester_id
      WHERE br.request_id = ?
      LIMIT 1
    `,
    )
    .get(requestId) as DbBloodRequestRow & { requester_name: string; requester_email: string };

  res.status(201).json({
    message: `Successfully notified ${newlyTargetable.length} ranked donor(s) for request ${requestId}.`,
    notifiedCount: newlyTargetable.length,
    request: {
      ...toSafeBloodRequest(updatedRow, true, true),
      requesterName: updatedRow.requester_name,
      requesterEmail: updatedRow.requester_email,
    },
  });
});

/**
 * PATCH /api/hospital/requests/:requestId/rare-flag
 * Allows the assigned verified hospital to classify (or unclassify) a blood request
 * as Rare / Limited-Availability with a transparent sandbox coordination/service fee.
 * Normal blood requests remain strictly free (₹0).
 */
hospitalRouter.patch('/requests/:requestId/rare-flag', requireVerifiedHospital, (req, res) => {
  const hospital = req.hospital!;
  const requestId = String(req.params.requestId || '').trim();
  const isRareOrLimited = Boolean(req.body?.isRareOrLimited);
  const rawFee = Number(req.body?.coordinationFeeAmount ?? 500);
  const rareReason = typeof req.body?.rareReason === 'string' ? req.body.rareReason.trim() : '';

  const existing = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Blood request not found.' });
    return;
  }

  if (existing.hospital_id !== hospital.hospital_id) {
    res.status(403).json({
      error: 'Access denied. Hospitals can only classify blood requests assigned to their facility.',
    });
    return;
  }

  if (['Completed', 'Cancelled', 'Rejected'].includes(existing.request_status)) {
    res.status(400).json({
      error: `Cannot update rare/limited classification on a ${existing.request_status.toLowerCase()} request.`,
    });
    return;
  }

  const paidPayment = db
    .prepare(
      `SELECT payment_id, transaction_id FROM payments WHERE request_id = ? AND payment_status = 'Successful' LIMIT 1`,
    )
    .get(requestId) as { payment_id: string; transaction_id: string } | undefined;

  if (!isRareOrLimited && paidPayment) {
    res.status(400).json({
      error: `Cannot revert to Free because sandbox coordination payment ${paidPayment.transaction_id} has already succeeded.`,
    });
    return;
  }

  let feeAmount = 0;
  let savedReason: string | null = null;

  if (isRareOrLimited) {
    if (!Number.isInteger(rawFee) || rawFee < 100 || rawFee > 5000) {
      res.status(400).json({
        error: 'Sandbox coordination fee must be a whole number between ₹100 and ₹5,000.',
        fieldErrors: { coordinationFeeAmount: 'Enter a whole amount between ₹100 and ₹5,000.' },
      });
      return;
    }
    if (rareReason.length < 5) {
      res.status(400).json({
        error: 'Provide a clear rare/limited availability justification (at least 5 characters).',
        fieldErrors: { rareReason: 'Justification must be at least 5 characters.' },
      });
      return;
    }
    feeAmount = rawFee;
    savedReason = rareReason.slice(0, 300);
  }

  const now = new Date().toISOString();
  const flagTx = db.transaction(() => {
    db.prepare(`
      UPDATE blood_requests
      SET is_rare_or_limited = ?, rare_reason = ?, coordination_fee_amount = ?, updated_at = ?
      WHERE request_id = ?
    `).run(isRareOrLimited ? 1 : 0, savedReason, feeAmount, now, requestId);

    appendRequestStatusHistory({
      requestId,
      previousStatus: existing.request_status,
      newStatus: existing.request_status,
      updatedBy: hospital.hospital_id,
      updatedByName: hospital.hospital_name,
      updatedByRole: 'hospital',
      remarks: isRareOrLimited
        ? `Classified as Rare / Limited-Availability by ${hospital.hospital_name} (Sandbox coordination fee: ₹${feeAmount}). Reason: ${savedReason}`
        : `Reverted to Standard Free Request (₹0) by ${hospital.hospital_name}.`,
      timestamp: now,
    });

    createNotification({
      recipientId: existing.requester_id,
      title: isRareOrLimited
        ? `Rare / Limited-Availability Fee Notice (${requestId})`
        : `Request Returned to Free Standard Coordination (${requestId})`,
      message: isRareOrLimited
        ? `${hospital.hospital_name} classified request ${requestId} as Rare / Limited-Availability (${savedReason}). A ₹${feeAmount} sandbox administrative coordination fee is available in My Blood Requests. Voluntary donors are never paid for blood.`
        : `${hospital.hospital_name} returned request ${requestId} to standard free coordination (₹0).`,
      notificationType: isRareOrLimited ? 'rare_request_flagged' : 'rare_request_cleared',
      relatedRecordId: requestId,
      targetRoute: '/requests',
    });
  });

  flagTx();

  const updatedRow = db
    .prepare(
      `
      SELECT br.*, u.full_name AS requester_name, u.email AS requester_email
      FROM blood_requests br
      JOIN users u ON u.user_id = br.requester_id
      WHERE br.request_id = ?
      LIMIT 1
    `,
    )
    .get(requestId) as DbBloodRequestRow & { requester_name: string; requester_email: string };

  res.json({
    message: isRareOrLimited
      ? `Request ${requestId} classified as Rare / Limited-Availability with a ₹${feeAmount} sandbox coordination fee.`
      : `Request ${requestId} reverted to Standard Free (₹0).`,
    request: {
      ...toSafeBloodRequest(updatedRow, true, true),
      requesterName: updatedRow.requester_name,
      requesterEmail: updatedRow.requester_email,
    },
  });
});

/**
 * PATCH /api/hospital/requests/:requestId/complete
 * Allows the assigned verified hospital to mark a coordinated blood request as Completed
 * and optionally record a verified donation_history entry for the participating donor.
 */
hospitalRouter.patch('/requests/:requestId/complete', requireVerifiedHospital, (req, res) => {
  const hospital = req.hospital!;
  const requestId = String(req.params.requestId || '').trim();
  const remarks = typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : '';
  const recordDonation = Boolean(req.body?.recordDonation);
  const selectedDonorId =
    typeof req.body?.donorId === 'string' ? req.body.donorId.trim() : '';
  const rawDonationDate =
    typeof req.body?.donationDate === 'string' ? req.body.donationDate.trim() : '';
  const rawUnitsDonated = Number(req.body?.unitsDonated ?? 1);

  const existing = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Blood request not found.' });
    return;
  }

  if (existing.hospital_id !== hospital.hospital_id) {
    res.status(403).json({
      error: 'Access denied. Hospitals can only complete blood requests assigned to their facility.',
    });
    return;
  }

  if (['Completed', 'Cancelled', 'Rejected'].includes(existing.request_status)) {
    res.status(400).json({
      error: `Request is already ${existing.request_status.toLowerCase()}.`,
    });
    return;
  }

  if (existing.request_status === 'Hospital Verification' || existing.request_status === 'Created') {
    res.status(400).json({
      error: 'Verify the blood request before marking it as completed.',
    });
    return;
  }

  const now = new Date().toISOString();
  const todayDateOnly = now.slice(0, 10);
  const acceptedDonors = db
    .prepare(
      `
      SELECT d.donor_id, d.user_id, d.blood_group, d.last_donation_date, u.full_name
      FROM donor_responses dr
      JOIN donors d ON d.donor_id = dr.donor_id
      JOIN users u ON u.user_id = d.user_id
      WHERE dr.request_id = ? AND dr.response_status = 'Accepted'
    `,
    )
    .all(requestId) as Array<{
    donor_id: string;
    user_id: string;
    blood_group: DbDonorRow['blood_group'];
    last_donation_date: string | null;
    full_name: string;
  }>;

  let targetDonorForHistory: {
    donor_id: string;
    user_id: string;
    blood_group: DbDonorRow['blood_group'];
    last_donation_date: string | null;
    full_name: string;
  } | null = null;

  let effectiveDonationDate = todayDateOnly;
  let effectiveUnits = 1;

  if (recordDonation || selectedDonorId) {
    const donorIdToUse = selectedDonorId || acceptedDonors[0]?.donor_id || '';
    if (!donorIdToUse) {
      res.status(400).json({
        error: 'Select a voluntary donor to record in Donation History, or uncheck Record Donation.',
      });
      return;
    }

    const foundDonor = db
      .prepare(
        `
        SELECT d.donor_id, d.user_id, d.blood_group, d.last_donation_date, u.full_name
        FROM donors d
        JOIN users u ON u.user_id = d.user_id
        WHERE d.donor_id = ?
        LIMIT 1
      `,
      )
      .get(donorIdToUse) as
      | {
          donor_id: string;
          user_id: string;
          blood_group: DbDonorRow['blood_group'];
          last_donation_date: string | null;
          full_name: string;
        }
      | undefined;

    if (!foundDonor) {
      res.status(404).json({ error: 'Selected donor record was not found.' });
      return;
    }

    effectiveDonationDate = rawDonationDate || todayDateOnly;
    if (!isValidDateOnlyString(effectiveDonationDate) || isFutureDateOnly(effectiveDonationDate)) {
      res.status(400).json({
        error: 'Donation date must be a valid date today or in the past.',
      });
      return;
    }

    if (!Number.isInteger(rawUnitsDonated) || rawUnitsDonated < 1 || rawUnitsDonated > 10) {
      res.status(400).json({ error: 'Units donated must be a whole number between 1 and 10.' });
      return;
    }
    effectiveUnits = rawUnitsDonated;
    targetDonorForHistory = foundDonor;
  }

  let createdHistoryId: string | null = null;

  const completeTx = db.transaction(() => {
    db.prepare(
      'UPDATE blood_requests SET request_status = ?, updated_at = ? WHERE request_id = ?',
    ).run('Completed', now, requestId);

    if (targetDonorForHistory) {
      createdHistoryId = `DON-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      db.prepare(`
        INSERT INTO donation_history (
          history_id, donor_id, request_id, hospital_id, blood_group, blood_component,
          units_donated, donation_date, donation_status, remarks, recorded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Verified', ?, ?, ?)
      `).run(
        createdHistoryId,
        targetDonorForHistory.donor_id,
        requestId,
        hospital.hospital_id,
        targetDonorForHistory.blood_group,
        existing.blood_component,
        effectiveUnits,
        effectiveDonationDate,
        remarks || `Verified donation recorded for coordinated request ${requestId}.`,
        `${hospital.hospital_name} (${hospital.hospital_id})`,
        now,
      );

      // Update donor's last_donation_date if empty or newer
      if (
        !targetDonorForHistory.last_donation_date ||
        effectiveDonationDate > targetDonorForHistory.last_donation_date
      ) {
        db.prepare('UPDATE donors SET last_donation_date = ?, updated_at = ? WHERE donor_id = ?').run(
          effectiveDonationDate,
          now,
          targetDonorForHistory.donor_id,
        );
      }

      createNotification({
        recipientId: targetDonorForHistory.user_id,
        title: `Verified Donation Recorded (${createdHistoryId})`,
        message: `${hospital.hospital_name} logged your ${effectiveUnits} unit(s) ${existing.blood_component} donation on ${effectiveDonationDate} for request ${requestId}. View your Donation History anytime.`,
        notificationType: 'donation_recorded',
        relatedRecordId: createdHistoryId,
        targetRoute: '/donor/donations',
      });
    }

    appendRequestStatusHistory({
      requestId,
      previousStatus: existing.request_status,
      newStatus: 'Completed',
      updatedBy: hospital.hospital_id,
      updatedByName: hospital.hospital_name,
      updatedByRole: 'hospital',
      remarks:
        remarks ||
        (createdHistoryId
          ? `Coordination completed by ${hospital.hospital_name}. Verified donation ${createdHistoryId} logged in Donation History.`
          : `Coordination completed and confirmed by ${hospital.hospital_name}.`),
      timestamp: now,
    });

    createNotification({
      recipientId: existing.requester_id,
      title: `Blood Request ${requestId} Completed`,
      message: `${hospital.hospital_name} marked your ${existing.blood_group} ${existing.blood_component} request as Completed.`,
      notificationType: 'request_completed',
      relatedRecordId: requestId,
      targetRoute: '/requests',
    });

    for (const donor of acceptedDonors) {
      if (targetDonorForHistory && donor.donor_id === targetDonorForHistory.donor_id) {
        continue;
      }
      createNotification({
        recipientId: donor.user_id,
        title: `Donation Coordination Completed (${requestId})`,
        message: `${hospital.hospital_name} marked request ${requestId} as Completed. Thank you for your voluntary support.`,
        notificationType: 'request_completed',
        relatedRecordId: requestId,
        targetRoute: '/donor/invitations',
      });
    }
  });

  completeTx();

  const updatedRow = db
    .prepare(
      `
      SELECT br.*, u.full_name AS requester_name, u.email AS requester_email
      FROM blood_requests br
      JOIN users u ON u.user_id = br.requester_id
      WHERE br.request_id = ?
      LIMIT 1
    `,
    )
    .get(requestId) as DbBloodRequestRow & { requester_name: string; requester_email: string };

  res.json({
    message: createdHistoryId
      ? `Blood request ${requestId} marked as Completed and verified donation ${createdHistoryId} recorded.`
      : `Blood request ${requestId} marked as Completed.`,
    donationHistoryId: createdHistoryId,
    request: {
      ...toSafeBloodRequest(updatedRow, true, true),
      requesterName: updatedRow.requester_name,
      requesterEmail: updatedRow.requester_email,
    },
  });
});

/**
 * GET /api/hospital/donations
 * Lists all verified donation history records logged by THIS verified hospital,
 * plus active enrolled donors & facility requests for direct donation logging.
 */
hospitalRouter.get('/donations', requireVerifiedHospital, (req, res) => {
  const hospital = req.hospital!;

  const rows = db
    .prepare(
      `
      SELECT
        dh.*,
        u.full_name AS donor_name,
        u.email AS donor_email,
        d.contact_number AS donor_contact,
        br.patient_reference AS request_patient_reference
      FROM donation_history dh
      JOIN donors d ON d.donor_id = dh.donor_id
      JOIN users u ON u.user_id = d.user_id
      LEFT JOIN blood_requests br ON br.request_id = dh.request_id
      WHERE dh.hospital_id = ?
      ORDER BY dh.donation_date DESC, dh.created_at DESC
    `,
    )
    .all(hospital.hospital_id) as Array<
    DbDonationHistoryRow & {
      donor_name: string;
      donor_email: string;
      donor_contact: string;
      request_patient_reference: string | null;
    }
  >;

  const donors = db
    .prepare(
      `
      SELECT d.donor_id, u.full_name, u.email, d.blood_group, d.location
      FROM donors d
      JOIN users u ON u.user_id = d.user_id
      WHERE u.account_status = 'active'
      ORDER BY u.full_name ASC
    `,
    )
    .all() as Array<{
    donor_id: string;
    full_name: string;
    email: string;
    blood_group: string;
    location: string;
  }>;

  const facilityRequests = db
    .prepare(
      `
      SELECT request_id, patient_reference, blood_group, blood_component, request_status
      FROM blood_requests
      WHERE hospital_id = ? AND request_status NOT IN ('Cancelled', 'Rejected')
      ORDER BY created_at DESC
      LIMIT 30
    `,
    )
    .all(hospital.hospital_id) as Array<{
    request_id: string;
    patient_reference: string;
    blood_group: string;
    blood_component: string;
    request_status: string;
  }>;

  res.json({
    donations: rows.map((row) => ({
      ...toSafeDonationHistory(row),
      hospitalName: hospital.hospital_name,
      hospitalCity: hospital.city,
      donorName: row.donor_name,
      donorEmail: row.donor_email,
      donorContact: row.donor_contact,
      patientReference: row.request_patient_reference,
    })),
    enrolledDonors: donors.map((d) => ({
      donorId: d.donor_id,
      fullName: d.full_name,
      email: d.email,
      bloodGroup: d.blood_group,
      location: d.location,
    })),
    facilityRequests: facilityRequests.map((r) => ({
      requestId: r.request_id,
      patientReference: r.patient_reference,
      bloodGroup: r.blood_group,
      bloodComponent: r.blood_component,
      requestStatus: r.request_status,
    })),
  });
});

/**
 * POST /api/hospital/donations
 * Allows a verified hospital to log a verified voluntary donation directly into `donation_history`.
 */
hospitalRouter.post('/donations', requireVerifiedHospital, (req, res) => {
  const hospital = req.hospital!;
  const donorId = typeof req.body?.donorId === 'string' ? req.body.donorId.trim() : '';
  const requestId =
    typeof req.body?.requestId === 'string' && req.body.requestId.trim().length > 0
      ? req.body.requestId.trim()
      : null;
  const bloodComponent =
    typeof req.body?.bloodComponent === 'string'
      ? (req.body.bloodComponent.trim() as BloodComponent)
      : ('Whole Blood' as BloodComponent);
  const unitsDonated = Number(req.body?.unitsDonated ?? 1);
  const donationDate =
    typeof req.body?.donationDate === 'string'
      ? req.body.donationDate.trim()
      : new Date().toISOString().slice(0, 10);
  const remarks = typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 400) : '';

  const fieldErrors: Record<string, string> = {};
  if (!donorId) fieldErrors.donorId = 'Select an enrolled donor.';
  if (!BLOOD_COMPONENTS.includes(bloodComponent)) {
    fieldErrors.bloodComponent = 'Select a valid blood component.';
  }
  if (!Number.isInteger(unitsDonated) || unitsDonated < 1 || unitsDonated > 10) {
    fieldErrors.unitsDonated = 'Units donated must be a whole number between 1 and 10.';
  }
  if (!isValidDateOnlyString(donationDate) || isFutureDateOnly(donationDate)) {
    fieldErrors.donationDate = 'Donation date must be today or an earlier valid date.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({
      error: 'Please review the donation record fields.',
      fieldErrors,
    });
    return;
  }

  const donorRow = db
    .prepare(
      `
      SELECT d.*, u.full_name AS donor_name, u.email AS donor_email
      FROM donors d
      JOIN users u ON u.user_id = d.user_id
      WHERE d.donor_id = ?
      LIMIT 1
    `,
    )
    .get(donorId) as (DbDonorRow & { donor_name: string; donor_email: string }) | undefined;

  if (!donorRow) {
    res.status(404).json({ error: 'Selected donor profile was not found.' });
    return;
  }

  let linkedPatientRef: string | null = null;
  if (requestId) {
    const reqRow = db
      .prepare('SELECT request_id, hospital_id, patient_reference FROM blood_requests WHERE request_id = ? LIMIT 1')
      .get(requestId) as
      | { request_id: string; hospital_id: string | null; patient_reference: string }
      | undefined;

    if (!reqRow) {
      res.status(404).json({ error: 'Linked blood request not found.' });
      return;
    }
    if (reqRow.hospital_id !== hospital.hospital_id) {
      res.status(403).json({
        error: 'Access denied. You can only link donations to requests assigned to your own hospital.',
      });
      return;
    }
    linkedPatientRef = reqRow.patient_reference;
  }

  const now = new Date().toISOString();
  const historyId = `DON-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const logTx = db.transaction(() => {
    db.prepare(`
      INSERT INTO donation_history (
        history_id, donor_id, request_id, hospital_id, blood_group, blood_component,
        units_donated, donation_date, donation_status, remarks, recorded_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Verified', ?, ?, ?)
    `).run(
      historyId,
      donorRow.donor_id,
      requestId,
      hospital.hospital_id,
      donorRow.blood_group,
      bloodComponent,
      unitsDonated,
      donationDate,
      remarks || `Verified voluntary donation recorded at ${hospital.hospital_name}.`,
      `${hospital.hospital_name} (${hospital.hospital_id})`,
      now,
    );

    if (!donorRow.last_donation_date || donationDate > donorRow.last_donation_date) {
      db.prepare('UPDATE donors SET last_donation_date = ?, updated_at = ? WHERE donor_id = ?').run(
        donationDate,
        now,
        donorRow.donor_id,
      );
    }

    createNotification({
      recipientId: donorRow.user_id,
      title: `Verified Donation Recorded (${historyId})`,
      message: `${hospital.hospital_name} recorded your voluntary ${donorRow.blood_group} ${bloodComponent} donation (${unitsDonated} unit${unitsDonated === 1 ? '' : 's'}) on ${donationDate}.`,
      notificationType: 'donation_recorded',
      relatedRecordId: historyId,
      targetRoute: '/donor/donations',
    });
  });

  logTx();

  const createdRow = db
    .prepare('SELECT * FROM donation_history WHERE history_id = ? LIMIT 1')
    .get(historyId) as DbDonationHistoryRow;

  res.status(201).json({
    message: `Verified donation ${historyId} recorded for ${donorRow.donor_name}.`,
    donation: {
      ...toSafeDonationHistory(createdRow),
      hospitalName: hospital.hospital_name,
      hospitalCity: hospital.city,
      donorName: donorRow.donor_name,
      donorEmail: donorRow.donor_email,
      donorContact: donorRow.contact_number,
      patientReference: linkedPatientRef,
    },
  });
});

/**
 * GET /api/hospital/blood-reports
 * Lists donors' latest blood reports for verified hospital clinical verification.
 */
hospitalRouter.get('/blood-reports', requireVerifiedHospital, (_req, res) => {
  syncAllBloodReportFreshness();

  const rows = db
    .prepare(
      `
      SELECT
        br.*,
        d.blood_group AS donor_blood_group,
        d.location AS donor_location,
        d.availability AS donor_availability,
        d.last_donation_date AS donor_last_donation_date,
        u.full_name AS donor_name,
        u.email AS donor_email,
        d.contact_number AS donor_contact
      FROM blood_reports br
      JOIN donors d ON d.donor_id = br.donor_id
      JOIN users u ON u.user_id = d.user_id
      WHERE br.is_latest = 1
      ORDER BY
        CASE br.hospital_verification_status
          WHEN 'Pending Hospital Review' THEN 1
          WHEN 'Approved' THEN 2
          ELSE 3
        END,
        br.upload_date DESC
    `,
    )
    .all() as Array<
    DbBloodReportRow & {
      donor_blood_group: string;
      donor_location: string;
      donor_availability: string;
      donor_last_donation_date: string | null;
      donor_name: string;
      donor_email: string;
      donor_contact: string;
    }
  >;

  const reports = rows.map((row) => ({
    ...toSafeBloodReport(row),
    donorName: row.donor_name,
    donorEmail: row.donor_email,
    donorContact: row.donor_contact,
    donorBloodGroup: row.donor_blood_group,
    donorLocation: row.donor_location,
    donorAvailability: row.donor_availability,
    donorLastDonationDate: row.donor_last_donation_date,
  }));

  res.json({ reports });
});

/**
 * PATCH /api/hospital/blood-reports/:reportId/review
 * Allows a verified hospital to Approve or Reject a donor's blood report.
 * Enforces project-defined freshness guardrail: Outdated (21+ days) reports cannot be approved.
 */
hospitalRouter.patch('/blood-reports/:reportId/review', requireVerifiedHospital, (req, res) => {
  const hospital = req.hospital!;
  const reportId = String(req.params.reportId || '').trim();
  const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim() : '';
  const rejectionReason =
    typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';

  if (decision !== 'Approved' && decision !== 'Rejected') {
    res.status(400).json({ error: 'Decision must be either "Approved" or "Rejected".' });
    return;
  }

  if (decision === 'Rejected' && rejectionReason.length < 5) {
    res.status(400).json({
      error: 'Please enter a clear rejection reason (at least 5 characters).',
      fieldErrors: { rejectionReason: 'Rejection reason must be at least 5 characters.' },
    });
    return;
  }

  const row = db
    .prepare('SELECT * FROM blood_reports WHERE report_id = ? LIMIT 1')
    .get(reportId) as DbBloodReportRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Blood report not found.' });
    return;
  }

  syncAllBloodReportFreshness(row.donor_id);
  const refreshed = db
    .prepare('SELECT * FROM blood_reports WHERE report_id = ? LIMIT 1')
    .get(reportId) as DbBloodReportRow;
  const safeBefore = toSafeBloodReport(refreshed);

  if (decision === 'Approved' && safeBefore.freshnessStatus === 'Outdated') {
    res.status(400).json({
      error:
        'This blood report is Outdated (21+ days since blood test date) and cannot be approved under project-defined freshness rules. Ask the donor to upload a newly tested report.',
    });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE blood_reports
    SET hospital_verification_status = ?,
        reviewed_by = ?,
        review_date = ?,
        rejection_reason = ?
    WHERE report_id = ?
  `).run(
    decision,
    `${hospital.hospital_name} (${hospital.hospital_id})`,
    now,
    decision === 'Rejected' ? rejectionReason : null,
    reportId,
  );

  const updated = db
    .prepare('SELECT * FROM blood_reports WHERE report_id = ? LIMIT 1')
    .get(reportId) as DbBloodReportRow;

  const donorOwner = db
    .prepare('SELECT user_id FROM donors WHERE donor_id = ? LIMIT 1')
    .get(row.donor_id) as { user_id: string } | undefined;

  if (donorOwner) {
    createNotification({
      recipientId: donorOwner.user_id,
      title:
        decision === 'Approved'
          ? 'Blood Report Approved by Hospital'
          : 'Blood Report Rejected by Hospital',
      message:
        decision === 'Approved'
          ? `${hospital.hospital_name} approved your blood report (${reportId}). Your profile is eligible for matching while within 14 days of your blood test date.`
          : `${hospital.hospital_name} rejected your blood report (${reportId}): ${rejectionReason}`,
      notificationType: decision === 'Approved' ? 'report_approved' : 'report_rejected',
      relatedRecordId: reportId,
      targetRoute: '/donor/reports',
    });
  }

  res.json({
    message:
      decision === 'Approved'
        ? `Blood report ${reportId} approved by ${hospital.hospital_name}.`
        : `Blood report ${reportId} rejected by ${hospital.hospital_name}.`,
    report: toSafeBloodReport(updated),
  });
});
