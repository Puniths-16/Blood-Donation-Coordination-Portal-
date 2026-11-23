import crypto from 'crypto';
import { Router } from 'express';
import { requireAuth, requireRole } from '../auth.ts';
import {
  appendRequestStatusHistory,
  createAdminNotifications,
  createNotification,
  db,
  toSafeBloodRequest,
  type DbBloodRequestRow,
  type DbHospitalRow,
} from '../db.ts';
import { calculateDynamicRequestPriority } from '../services/domainRules.ts';
import { validateBloodRequestInput } from '../validation.ts';

export const requestRouter = Router();

/**
 * GET /api/requests/hospitals-options
 * Returns Admin-Approved hospitals available for compulsory request assignment.
 */
requestRouter.get('/hospitals-options', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `
      SELECT hospital_id, hospital_name, city, location, address, phone
      FROM hospitals
      WHERE verification_status = 'Approved'
      ORDER BY hospital_name ASC
    `,
    )
    .all() as Array<{
    hospital_id: string;
    hospital_name: string;
    city: string;
    location: string;
    address: string;
    phone: string;
  }>;

  res.json({
    hospitals: rows.map((h) => ({
      hospitalId: h.hospital_id,
      hospitalName: h.hospital_name,
      location: `${h.location}, ${h.city}`,
      address: h.address,
      phone: h.phone,
    })),
  });
});

/**
 * GET /api/requests/mine
 * Returns all blood requests submitted by the authenticated user with dynamic priority
 * and timestamped status history.
 */
requestRouter.get('/mine', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM blood_requests WHERE requester_id = ? ORDER BY created_at DESC')
    .all(req.user!.userId) as DbBloodRequestRow[];

  const updatePriorityStmt = db.prepare(
    'UPDATE blood_requests SET request_priority = ? WHERE request_id = ?',
  );

  const requests = rows.map((row) => {
    const safe = toSafeBloodRequest(row, true);
    if (safe.requestPriority !== row.request_priority) {
      updatePriorityStmt.run(safe.requestPriority, row.request_id);
    }
    return safe;
  });

  res.json({ requests });
});

/**
 * POST /api/requests
 * Creates a blood request for any authenticated standard user (donor or non-donor).
 * - Verified hospital selected -> assigned to hospital with status 'Hospital Verification'
 * - Unlisted hospital submitted -> held as 'Pending Hospital Onboarding' + Admin lead logged
 * - Request priority calculated automatically on the server from requiredDate
 */
requestRouter.post('/', requireAuth, requireRole('user'), (req, res) => {
  const validation = validateBloodRequestInput((req.body ?? {}) as Record<string, unknown>);
  if (!validation.ok || !validation.data) {
    res.status(400).json({
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const input = validation.data;

  let resolvedHospitalId: string | null = null;
  let resolvedHospitalName = input.hospitalName;
  let resolvedHospitalLocation = input.hospitalLocation;
  let isUnlisted = input.isUnlistedHospital;

  if (!isUnlisted && input.hospitalId) {
    const verifiedHospital = db
      .prepare(
        `SELECT * FROM hospitals WHERE hospital_id = ? AND verification_status = 'Approved' LIMIT 1`,
      )
      .get(input.hospitalId) as DbHospitalRow | undefined;

    if (!verifiedHospital) {
      res.status(400).json({
        error:
          'Selected hospital is not verified or does not exist. Choose an approved hospital or submit unlisted hospital details.',
        fieldErrors: { hospitalName: 'Please select an approved hospital from the list.' },
      });
      return;
    }

    resolvedHospitalId = verifiedHospital.hospital_id;
    resolvedHospitalName = verifiedHospital.hospital_name;
    resolvedHospitalLocation = `${verifiedHospital.location}, ${verifiedHospital.city}`;
    isUnlisted = false;
  } else {
    isUnlisted = true;
    resolvedHospitalId = null;
  }

  const priority = calculateDynamicRequestPriority(input.requiredDate);
  const now = new Date().toISOString();
  const requestId = `REQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const initialStatus = isUnlisted ? 'Pending Hospital Onboarding' : 'Hospital Verification';

  const createTx = db.transaction(() => {
    db.prepare(`
      INSERT INTO blood_requests (
        request_id, requester_id, hospital_id, hospital_name, hospital_location,
        is_unlisted_hospital, patient_reference, blood_group, blood_component,
        units_required, required_date, location, contact_number, additional_info,
        request_priority, request_status, is_rare_or_limited, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      requestId,
      req.user!.userId,
      resolvedHospitalId,
      resolvedHospitalName,
      resolvedHospitalLocation,
      isUnlisted ? 1 : 0,
      input.patientReference,
      input.bloodGroup,
      input.bloodComponent,
      input.unitsRequired,
      input.requiredDate,
      input.location,
      input.contactNumber,
      input.additionalInfo,
      priority.requestPriority,
      initialStatus,
      now,
      now,
    );

    appendRequestStatusHistory({
      requestId,
      previousStatus: null,
      newStatus: initialStatus,
      updatedBy: req.user!.userId,
      updatedByName: req.user!.fullName,
      updatedByRole: req.user!.role,
      remarks: isUnlisted
        ? `Blood request created with unlisted hospital "${resolvedHospitalName}". Submitted for administrator onboarding review.`
        : `Blood request created and assigned to ${resolvedHospitalName} for hospital verification.`,
      timestamp: now,
    });

    if (isUnlisted) {
      db.prepare(`
        INSERT INTO hospital_onboarding_requests (
          lead_id, submitted_by, request_id, hospital_name, hospital_location,
          hospital_contact, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'Pending Admin Review', ?)
      `).run(
        `HLD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        req.user!.userId,
        requestId,
        resolvedHospitalName,
        resolvedHospitalLocation,
        input.hospitalContact,
        now,
      );

      createAdminNotifications({
        title: `Unlisted Hospital Lead (${requestId})`,
        message: `${req.user!.fullName} submitted blood request ${requestId} for unlisted hospital "${resolvedHospitalName}" (${resolvedHospitalLocation}).`,
        notificationType: 'hospital_lead',
        relatedRecordId: requestId,
        targetRoute: '/admin/requests',
      });
    } else if (resolvedHospitalId) {
      const hospUser = db
        .prepare('SELECT user_id FROM hospitals WHERE hospital_id = ? LIMIT 1')
        .get(resolvedHospitalId) as { user_id: string } | undefined;

      if (hospUser) {
        createNotification({
          recipientId: hospUser.user_id,
          title: `New Blood Request Assigned · ${input.bloodGroup} (${priority.requestPriority})`,
          message: `${req.user!.fullName} submitted request ${requestId} (${input.unitsRequired} unit(s) of ${input.bloodGroup} ${input.bloodComponent}, required ${input.requiredDate}) for verification.`,
          notificationType: 'request_created',
          relatedRecordId: requestId,
          targetRoute: '/hospital/requests',
        });
      }
    }
  });

  createTx();

  const createdRow = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow;

  res.status(201).json({
    message: isUnlisted
      ? 'Blood request saved and unlisted hospital submitted for administrator review. It will not trigger donor matching until the hospital is verified.'
      : `Blood request submitted and assigned to ${resolvedHospitalName} for verification.`,
    request: toSafeBloodRequest(createdRow, true),
  });
});

/**
 * PUT /api/requests/:requestId
 * Allows the owning requester to edit an open blood request.
 */
requestRouter.put('/:requestId', requireAuth, requireRole('user'), (req, res) => {
  const requestId = String(req.params.requestId || '').trim();
  const existing = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Blood request not found.' });
    return;
  }

  if (existing.requester_id !== req.user!.userId) {
    res.status(403).json({ error: 'You are not authorized to edit this blood request.' });
    return;
  }

  const nonEditableStatuses = ['Completed', 'Cancelled', 'Rejected'];
  if (nonEditableStatuses.includes(existing.request_status)) {
    res.status(400).json({
      error: `Requests with status "${existing.request_status}" cannot be modified.`,
    });
    return;
  }

  const validation = validateBloodRequestInput((req.body ?? {}) as Record<string, unknown>);
  if (!validation.ok || !validation.data) {
    res.status(400).json({
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const input = validation.data;
  const priority = calculateDynamicRequestPriority(input.requiredDate);
  const now = new Date().toISOString();

  // If the request was already verified and details change, return it to Hospital Verification
  const nextStatus =
    existing.request_status === 'Verified' ? 'Hospital Verification' : existing.request_status;

  const updateTx = db.transaction(() => {
    db.prepare(`
      UPDATE blood_requests
      SET hospital_name = ?, hospital_location = ?, patient_reference = ?,
          blood_group = ?, blood_component = ?, units_required = ?,
          required_date = ?, location = ?, contact_number = ?,
          additional_info = ?, request_priority = ?, request_status = ?, updated_at = ?
      WHERE request_id = ?
    `).run(
      existing.hospital_id ? existing.hospital_name : input.hospitalName,
      existing.hospital_id ? existing.hospital_location : input.hospitalLocation,
      input.patientReference,
      input.bloodGroup,
      input.bloodComponent,
      input.unitsRequired,
      input.requiredDate,
      input.location,
      input.contactNumber,
      input.additionalInfo,
      priority.requestPriority,
      nextStatus,
      now,
      requestId,
    );

    appendRequestStatusHistory({
      requestId,
      previousStatus: existing.request_status,
      newStatus: nextStatus,
      updatedBy: req.user!.userId,
      updatedByName: req.user!.fullName,
      updatedByRole: req.user!.role,
      remarks:
        nextStatus !== existing.request_status
          ? 'Requester modified blood request details; returned to hospital verification.'
          : 'Requester updated blood request details.',
      timestamp: now,
    });
  });

  updateTx();

  const updatedRow = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow;

  res.json({
    message: 'Blood request updated successfully.',
    request: toSafeBloodRequest(updatedRow, true),
  });
});

/**
 * PATCH /api/requests/:requestId/cancel
 * Allows the owning requester to cancel an active blood request.
 */
requestRouter.patch('/:requestId/cancel', requireAuth, requireRole('user'), (req, res) => {
  const requestId = String(req.params.requestId || '').trim();
  const existing = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Blood request not found.' });
    return;
  }

  if (existing.requester_id !== req.user!.userId) {
    res.status(403).json({ error: 'You are not authorized to cancel this blood request.' });
    return;
  }

  if (existing.request_status === 'Completed' || existing.request_status === 'Cancelled') {
    res.status(400).json({
      error: `Request is already ${existing.request_status.toLowerCase()}.`,
    });
    return;
  }

  const now = new Date().toISOString();
  const cancelTx = db.transaction(() => {
    db.prepare(
      'UPDATE blood_requests SET request_status = ?, updated_at = ? WHERE request_id = ?',
    ).run('Cancelled', now, requestId);

    appendRequestStatusHistory({
      requestId,
      previousStatus: existing.request_status,
      newStatus: 'Cancelled',
      updatedBy: req.user!.userId,
      updatedByName: req.user!.fullName,
      updatedByRole: req.user!.role,
      remarks: 'Blood request cancelled by requester.',
      timestamp: now,
    });

    if (existing.hospital_id) {
      const hospUser = db
        .prepare('SELECT user_id FROM hospitals WHERE hospital_id = ? LIMIT 1')
        .get(existing.hospital_id) as { user_id: string } | undefined;
      if (hospUser) {
        createNotification({
          recipientId: hospUser.user_id,
          title: `Blood Request ${requestId} Cancelled`,
          message: `Requester ${req.user!.fullName} cancelled ${existing.blood_group} ${existing.blood_component} request ${requestId}.`,
          notificationType: 'request_cancelled',
          relatedRecordId: requestId,
          targetRoute: '/hospital/requests',
        });
      }
    }

    const notifiedDonors = db
      .prepare(
        `
        SELECT d.user_id
        FROM donor_responses dr
        JOIN donors d ON d.donor_id = dr.donor_id
        WHERE dr.request_id = ? AND dr.response_status IN ('Notified', 'Accepted')
      `,
      )
      .all(requestId) as Array<{ user_id: string }>;

    for (const donor of notifiedDonors) {
      createNotification({
        recipientId: donor.user_id,
        title: `Matched Request ${requestId} Cancelled`,
        message: `Blood request ${requestId} at ${existing.hospital_name} has been cancelled by the requester. No further action is required.`,
        notificationType: 'request_cancelled',
        relatedRecordId: requestId,
        targetRoute: '/donor/invitations',
      });
    }
  });

  cancelTx();

  const updatedRow = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow;

  res.json({
    message: 'Blood request has been cancelled.',
    request: toSafeBloodRequest(updatedRow, true),
  });
});
