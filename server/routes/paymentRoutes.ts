import crypto from 'crypto';
import { Router } from 'express';
import { requireAuth, requireRole } from '../auth.ts';
import {
  appendRequestStatusHistory,
  createAdminNotifications,
  createNotification,
  db,
  toSafeBloodRequest,
  toSafePayment,
  type DbBloodRequestRow,
  type DbHospitalRow,
  type DbPaymentRow,
  type PaymentStatus,
} from '../db.ts';

export const paymentRouter = Router();

const ALLOWED_METHODS = new Set(['Sandbox UPI', 'Sandbox Card', 'Sandbox NetBanking']);
const ALLOWED_OUTCOMES = new Set<PaymentStatus>(['Successful', 'Pending', 'Failed']);

// All requester payment endpoints require an authenticated standard user
paymentRouter.use(requireAuth, requireRole('user'));

/**
 * GET /api/payments/mine
 * Lists all sandbox coordination-fee transactions initiated by the authenticated requester.
 */
paymentRouter.get('/mine', (req, res) => {
  const rows = db
    .prepare(
      `
      SELECT
        p.*,
        br.blood_group AS request_blood_group,
        br.blood_component AS request_blood_component,
        br.hospital_name AS request_hospital_name,
        br.patient_reference AS request_patient_reference
      FROM payments p
      JOIN blood_requests br ON br.request_id = p.request_id
      WHERE p.user_id = ?
      ORDER BY p.payment_date DESC, p.rowid DESC
    `,
    )
    .all(req.user!.userId) as Array<
    DbPaymentRow & {
      request_blood_group: string;
      request_blood_component: string;
      request_hospital_name: string;
      request_patient_reference: string;
    }
  >;

  res.json({
    payments: rows.map((row) => ({
      ...toSafePayment(row),
      bloodGroup: row.request_blood_group,
      bloodComponent: row.request_blood_component,
      hospitalName: row.request_hospital_name,
      patientReference: row.request_patient_reference,
    })),
  });
});

/**
 * POST /api/payments/sandbox
 * Processes a simulated sandbox coordination/service fee payment ONLY for a blood request
 * classified as Rare / Limited-Availability by a Verified Hospital.
 * Normal blood requests remain strictly FREE (₹0) and are rejected with 400.
 */
paymentRouter.post('/sandbox', (req, res) => {
  const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
  const paymentMethod =
    typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod.trim() : '';
  const rawOutcome =
    typeof req.body?.simulatedOutcome === 'string' ? req.body.simulatedOutcome.trim() : '';

  if (!requestId) {
    res.status(400).json({ error: 'Blood request ID is required.' });
    return;
  }

  if (!ALLOWED_METHODS.has(paymentMethod)) {
    res.status(400).json({
      error: 'Select a valid sandbox payment method (Sandbox UPI, Sandbox Card, or Sandbox NetBanking).',
    });
    return;
  }

  if (!ALLOWED_OUTCOMES.has(rawOutcome as PaymentStatus)) {
    res.status(400).json({
      error: 'Simulated sandbox outcome must be Successful, Pending, or Failed.',
    });
    return;
  }

  const simulatedOutcome = rawOutcome as PaymentStatus;

  const requestRow = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow | undefined;

  if (!requestRow) {
    res.status(404).json({ error: 'Blood request not found.' });
    return;
  }

  if (requestRow.requester_id !== req.user!.userId) {
    res.status(403).json({
      error: 'Access denied. You can only submit coordination payments for your own blood requests.',
    });
    return;
  }

  if (requestRow.is_rare_or_limited !== 1 || requestRow.coordination_fee_amount <= 0) {
    res.status(400).json({
      error:
        'Normal blood requests are strictly free (₹0). Coordination fees apply only to requests classified as Rare / Limited-Availability by a verified hospital.',
    });
    return;
  }

  if (['Cancelled', 'Rejected', 'Completed'].includes(requestRow.request_status)) {
    res.status(400).json({
      error: `Cannot process payment because this request is ${requestRow.request_status.toLowerCase()}.`,
    });
    return;
  }

  const existingSuccess = db
    .prepare(
      `SELECT payment_id, transaction_id FROM payments WHERE request_id = ? AND payment_status = 'Successful' LIMIT 1`,
    )
    .get(requestId) as { payment_id: string; transaction_id: string } | undefined;

  if (existingSuccess) {
    res.status(409).json({
      error: `Sandbox coordination fee has already been paid (Transaction ${existingSuccess.transaction_id}).`,
    });
    return;
  }

  const hospitalRow = requestRow.hospital_id
    ? (db
        .prepare('SELECT * FROM hospitals WHERE hospital_id = ? LIMIT 1')
        .get(requestRow.hospital_id) as DbHospitalRow | undefined)
    : undefined;

  const now = new Date().toISOString();
  const paymentId = `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const transactionId = `TXN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const amount = requestRow.coordination_fee_amount;
  const failureReason =
    simulatedOutcome === 'Failed'
      ? 'Simulated sandbox gateway decline (insufficient test balance or bank timeout).'
      : null;

  const payTx = db.transaction(() => {
    db.prepare(`
      INSERT INTO payments (
        payment_id, request_id, user_id, amount, payment_method, transaction_id,
        payment_status, failure_reason, payment_date, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      paymentId,
      requestId,
      req.user!.userId,
      amount,
      paymentMethod,
      transactionId,
      simulatedOutcome,
      failureReason,
      now,
      now,
    );

    const statusRemark =
      simulatedOutcome === 'Successful'
        ? `Sandbox coordination fee of ₹${amount} paid via ${paymentMethod} (${transactionId}). Coordination/service fee only — voluntary donors are never paid.`
        : simulatedOutcome === 'Pending'
          ? `Sandbox coordination fee of ₹${amount} initiated via ${paymentMethod} (${transactionId}) — status Pending confirmation.`
          : `Sandbox coordination fee attempt of ₹${amount} via ${paymentMethod} (${transactionId}) failed in sandbox simulation.`;

    appendRequestStatusHistory({
      requestId,
      previousStatus: requestRow.request_status,
      newStatus: requestRow.request_status,
      updatedBy: req.user!.userId,
      updatedByName: req.user!.fullName,
      updatedByRole: 'user',
      remarks: statusRemark,
      timestamp: now,
    });

    createNotification({
      recipientId: req.user!.userId,
      title: `Sandbox Payment ${simulatedOutcome} (${transactionId})`,
      message:
        simulatedOutcome === 'Successful'
          ? `Your ₹${amount} sandbox coordination fee for rare/limited request ${requestId} succeeded via ${paymentMethod}.`
          : simulatedOutcome === 'Pending'
            ? `Your ₹${amount} sandbox coordination fee for request ${requestId} is currently Pending. You can resolve or retry it anytime from My Blood Requests.`
            : `Your ₹${amount} sandbox payment attempt for request ${requestId} failed. You can retry the sandbox payment from My Blood Requests.`,
      notificationType: `payment_${simulatedOutcome.toLowerCase()}`,
      relatedRecordId: requestId,
      targetRoute: '/requests',
    });

    if (hospitalRow && simulatedOutcome === 'Successful') {
      createNotification({
        recipientId: hospitalRow.user_id,
        title: `Coordination Fee Paid (${requestId})`,
        message: `${req.user!.fullName} completed the ₹${amount} sandbox coordination fee (${transactionId}) for rare/limited request ${requestId}.`,
        notificationType: 'payment_successful',
        relatedRecordId: requestId,
        targetRoute: '/hospital/requests',
      });
    }

    if (simulatedOutcome === 'Successful') {
      createAdminNotifications({
        title: `Sandbox Coordination Payment Recorded (${transactionId})`,
        message: `Requester ${req.user!.fullName} paid ₹${amount} via ${paymentMethod} for rare/limited blood request ${requestId}.`,
        notificationType: 'payment_successful',
        relatedRecordId: requestId,
        targetRoute: '/admin/analytics',
      });
    }
  });

  payTx();

  const createdPayment = db
    .prepare('SELECT * FROM payments WHERE payment_id = ? LIMIT 1')
    .get(paymentId) as DbPaymentRow;
  const refreshedRequest = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestId) as DbBloodRequestRow;

  res.status(201).json({
    message:
      simulatedOutcome === 'Successful'
        ? `Sandbox coordination fee of ₹${amount} succeeded (${transactionId}).`
        : simulatedOutcome === 'Pending'
          ? `Sandbox payment recorded as Pending (${transactionId}). Resolve it whenever ready.`
          : `Sandbox payment simulated as Failed (${transactionId}). You may retry immediately.`,
    payment: toSafePayment(createdPayment),
    request: toSafeBloodRequest(refreshedRequest, true, false),
  });
});

/**
 * PATCH /api/payments/:paymentId/resolve
 * Allows the requester to resolve an existing Pending sandbox payment to Successful or Failed.
 */
paymentRouter.patch('/:paymentId/resolve', (req, res) => {
  const paymentId = String(req.params.paymentId || '').trim();
  const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';

  if (nextStatus !== 'Successful' && nextStatus !== 'Failed') {
    res.status(400).json({ error: 'Resolved status must be either "Successful" or "Failed".' });
    return;
  }

  const paymentRow = db
    .prepare('SELECT * FROM payments WHERE payment_id = ? LIMIT 1')
    .get(paymentId) as DbPaymentRow | undefined;

  if (!paymentRow) {
    res.status(404).json({ error: 'Payment transaction not found.' });
    return;
  }

  if (paymentRow.user_id !== req.user!.userId) {
    res.status(403).json({ error: 'Access denied. You can only manage your own sandbox payments.' });
    return;
  }

  if (paymentRow.payment_status !== 'Pending') {
    res.status(400).json({
      error: `Only Pending sandbox payments can be resolved (current status: ${paymentRow.payment_status}).`,
    });
    return;
  }

  const requestRow = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(paymentRow.request_id) as DbBloodRequestRow | undefined;

  if (!requestRow) {
    res.status(404).json({ error: 'Associated blood request not found.' });
    return;
  }

  const hospitalRow = requestRow.hospital_id
    ? (db
        .prepare('SELECT * FROM hospitals WHERE hospital_id = ? LIMIT 1')
        .get(requestRow.hospital_id) as DbHospitalRow | undefined)
    : undefined;

  const now = new Date().toISOString();
  const failureReason =
    nextStatus === 'Failed'
      ? 'Pending sandbox transaction marked as failed during gateway settlement.'
      : null;

  const resolveTx = db.transaction(() => {
    db.prepare(`
      UPDATE payments
      SET payment_status = ?, failure_reason = ?, updated_at = ?
      WHERE payment_id = ?
    `).run(nextStatus, failureReason, now, paymentId);

    appendRequestStatusHistory({
      requestId: requestRow.request_id,
      previousStatus: requestRow.request_status,
      newStatus: requestRow.request_status,
      updatedBy: req.user!.userId,
      updatedByName: req.user!.fullName,
      updatedByRole: 'user',
      remarks:
        nextStatus === 'Successful'
          ? `Pending sandbox payment ${paymentRow.transaction_id} (₹${paymentRow.amount}) settled as Successful.`
          : `Pending sandbox payment ${paymentRow.transaction_id} (₹${paymentRow.amount}) marked as Failed.`,
      timestamp: now,
    });

    createNotification({
      recipientId: req.user!.userId,
      title: `Sandbox Payment ${nextStatus} (${paymentRow.transaction_id})`,
      message:
        nextStatus === 'Successful'
          ? `Your pending ₹${paymentRow.amount} coordination fee for request ${requestRow.request_id} is now confirmed Successful.`
          : `Your pending ₹${paymentRow.amount} coordination fee for request ${requestRow.request_id} failed to settle. You may submit a new attempt.`,
      notificationType: `payment_${nextStatus.toLowerCase()}`,
      relatedRecordId: requestRow.request_id,
      targetRoute: '/requests',
    });

    if (hospitalRow && nextStatus === 'Successful') {
      createNotification({
        recipientId: hospitalRow.user_id,
        title: `Coordination Fee Confirmed (${requestRow.request_id})`,
        message: `Sandbox payment ${paymentRow.transaction_id} (₹${paymentRow.amount}) for rare/limited request ${requestRow.request_id} settled as Successful.`,
        notificationType: 'payment_successful',
        relatedRecordId: requestRow.request_id,
        targetRoute: '/hospital/requests',
      });
    }

    if (nextStatus === 'Successful') {
      createAdminNotifications({
        title: `Sandbox Coordination Payment Settled (${paymentRow.transaction_id})`,
        message: `Pending payment ${paymentRow.transaction_id} (₹${paymentRow.amount}) for request ${requestRow.request_id} settled as Successful.`,
        notificationType: 'payment_successful',
        relatedRecordId: requestRow.request_id,
        targetRoute: '/admin/analytics',
      });
    }
  });

  resolveTx();

  const updatedPayment = db
    .prepare('SELECT * FROM payments WHERE payment_id = ? LIMIT 1')
    .get(paymentId) as DbPaymentRow;
  const refreshedRequest = db
    .prepare('SELECT * FROM blood_requests WHERE request_id = ? LIMIT 1')
    .get(requestRow.request_id) as DbBloodRequestRow;

  res.json({
    message:
      nextStatus === 'Successful'
        ? `Pending payment ${paymentRow.transaction_id} settled as Successful.`
        : `Pending payment ${paymentRow.transaction_id} marked as Failed.`,
    payment: toSafePayment(updatedPayment),
    request: toSafeBloodRequest(refreshedRequest, true, false),
  });
});
