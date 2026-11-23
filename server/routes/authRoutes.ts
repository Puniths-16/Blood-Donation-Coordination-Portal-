import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { clearAuthCookie, requireAuth, setAuthCookie, signSessionToken } from '../auth.ts';
import {
  createAdminNotifications,
  db,
  syncAllBloodReportFreshness,
  toSafeHospital,
  toSafeUser,
  type DbHospitalRow,
  type DbUserRow,
  type SafeHospital,
} from '../db.ts';
import { deleteUploadedFileSafe, hospitalDocsUpload } from '../uploads.ts';
import {
  validateHospitalRegisterInput,
  validateLoginInput,
  validateRegisterInput,
} from '../validation.ts';

export const authRouter = Router();

function refreshUserDonorReportFreshness(userId: string): void {
  const donor = db
    .prepare('SELECT donor_id FROM donors WHERE user_id = ? LIMIT 1')
    .get(userId) as { donor_id: string } | undefined;
  if (donor) {
    syncAllBloodReportFreshness(donor.donor_id);
  }
}

function getHospitalForUser(userId: string): SafeHospital | null {
  const row = db
    .prepare('SELECT * FROM hospitals WHERE user_id = ? LIMIT 1')
    .get(userId) as DbHospitalRow | undefined;
  return row ? toSafeHospital(row) : null;
}

function handleHospitalDocsMiddleware(req: Request, res: Response, next: NextFunction): void {
  hospitalDocsUpload.fields([
    { name: 'registrationCertificate', maxCount: 1 },
    { name: 'supportingDocument', maxCount: 1 },
  ])(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({
          error: 'Uploaded hospital document is too large. Maximum allowed size is 5 MB per file.',
          fieldErrors: { registrationCertificate: 'Each document must not exceed 5 MB.' },
        });
        return;
      }
      res.status(400).json({
        error: err.message,
        fieldErrors: { registrationCertificate: err.message },
      });
      return;
    }
    const message = err instanceof Error ? err.message : 'Invalid document upload.';
    res.status(400).json({
      error: message,
      fieldErrors: { registrationCertificate: message },
    });
  });
}

/**
 * POST /api/auth/register
 * Registers a single unified standard user account (`role = 'user'`).
 * Normal users never self-register as 'admin'.
 */
authRouter.post('/register', (req, res) => {
  const validation = validateRegisterInput((req.body ?? {}) as Record<string, unknown>);
  if (!validation.ok || !validation.data) {
    res.status(400).json({
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const { fullName, email, phone, location, address, password } = validation.data;

  const existing = db
    .prepare('SELECT user_id FROM users WHERE email = ? LIMIT 1')
    .get(email) as { user_id: string } | undefined;

  if (existing) {
    res.status(409).json({
      error: 'An account with this email address already exists.',
      fieldErrors: { email: 'This email address is already registered.' },
    });
    return;
  }

  const userId = `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const passwordHash = bcrypt.hashSync(password, 10);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (
      user_id, full_name, email, phone, address, location,
      password_hash, role, account_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'user', 'active', ?, ?)
  `).run(userId, fullName, email, phone, address, location, passwordHash, now, now);

  const createdRow = db
    .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
    .get(userId) as DbUserRow;

  const safeUser = toSafeUser(createdRow);
  const token = signSessionToken(safeUser);
  setAuthCookie(res, token, req);

  res.status(201).json({
    message: 'Account created successfully.',
    user: safeUser,
    hospital: null,
    token,
  });
});

/**
 * POST /api/auth/register-hospital
 * Separate Hospital Registration workflow with compulsory registration certificate upload.
 * Newly registered hospitals are always created as 'Pending Verification' and cannot
 * access the Hospital Dashboard until explicitly approved by the Admin.
 */
authRouter.post('/register-hospital', handleHospitalDocsMiddleware, (req, res) => {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  const regCert = files.registrationCertificate?.[0];
  const supportDoc = files.supportingDocument?.[0];

  const cleanupFiles = () => {
    deleteUploadedFileSafe(regCert?.path);
    deleteUploadedFileSafe(supportDoc?.path);
  };

  const validation = validateHospitalRegisterInput((req.body ?? {}) as Record<string, unknown>);
  const fieldErrors: Record<string, string> = { ...(validation.fieldErrors ?? {}) };

  if (!regCert) {
    fieldErrors.registrationCertificate =
      'Hospital Registration Certificate (PDF, JPEG, or PNG) is compulsory.';
  }

  if (!validation.ok || !validation.data || !regCert) {
    cleanupFiles();
    res.status(400).json({
      error: validation.error || 'Please review the highlighted hospital registration fields.',
      fieldErrors,
    });
    return;
  }

  const input = validation.data;

  const existingEmail = db
    .prepare('SELECT user_id FROM users WHERE email = ? LIMIT 1')
    .get(input.email) as { user_id: string } | undefined;

  if (existingEmail) {
    cleanupFiles();
    res.status(409).json({
      error: 'An account with this email address already exists.',
      fieldErrors: { email: 'This email address is already registered.' },
    });
    return;
  }

  const existingRegNo = db
    .prepare('SELECT hospital_id FROM hospitals WHERE registration_number = ? LIMIT 1')
    .get(input.registrationNumber) as { hospital_id: string } | undefined;

  if (existingRegNo) {
    cleanupFiles();
    res.status(409).json({
      error: 'A hospital with this registration number is already registered.',
      fieldErrors: {
        registrationNumber: 'This hospital registration number is already on file.',
      },
    });
    return;
  }

  const userId = `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const hospitalId = `HSP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const passwordHash = bcrypt.hashSync(input.password, 10);
  const now = new Date().toISOString();

  const registerTx = db.transaction(() => {
    db.prepare(`
      INSERT INTO users (
        user_id, full_name, email, phone, address, location,
        password_hash, role, account_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'hospital', 'active', ?, ?)
    `).run(
      userId,
      input.hospitalName,
      input.email,
      input.phone,
      input.address,
      `${input.location}, ${input.city}`,
      passwordHash,
      now,
      now,
    );

    db.prepare(`
      INSERT INTO hospitals (
        hospital_id, user_id, hospital_name, registration_number, address, city,
        location, email, phone, representative_name,
        document_location, document_original_name, document_mime_type, document_file_size,
        supporting_document_location, supporting_document_original_name,
        supporting_document_mime_type, supporting_document_file_size,
        verification_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Verification', ?, ?)
    `).run(
      hospitalId,
      userId,
      input.hospitalName,
      input.registrationNumber,
      input.address,
      input.city,
      input.location,
      input.email,
      input.phone,
      input.representativeName,
      regCert.filename,
      regCert.originalname,
      regCert.mimetype,
      regCert.size,
      supportDoc ? supportDoc.filename : null,
      supportDoc ? supportDoc.originalname : null,
      supportDoc ? supportDoc.mimetype : null,
      supportDoc ? supportDoc.size : null,
      now,
      now,
    );
  });

  try {
    registerTx();
  } catch (err) {
    cleanupFiles();
    throw err;
  }

  createAdminNotifications({
    title: `New Hospital Registration · ${input.hospitalName}`,
    message: `${input.hospitalName} (${input.city}, Reg #${input.registrationNumber}) submitted registration documents for administrator verification.`,
    notificationType: 'hospital_registered',
    relatedRecordId: hospitalId,
    targetRoute: '/admin/hospitals',
  });

  const createdUser = db
    .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
    .get(userId) as DbUserRow;
  const createdHospital = db
    .prepare('SELECT * FROM hospitals WHERE hospital_id = ? LIMIT 1')
    .get(hospitalId) as DbHospitalRow;

  const safeUser = toSafeUser(createdUser);
  const safeHospital = toSafeHospital(createdHospital);
  const token = signSessionToken(safeUser);
  setAuthCookie(res, token, req);

  res.status(201).json({
    message:
      'Hospital registration submitted. Your application is pending administrator verification before Hospital Dashboard access is enabled.',
    user: safeUser,
    hospital: safeHospital,
    token,
  });
});

/**
 * POST /api/auth/login
 * Authenticates registered accounts (User, Hospital, Admin) via email & password.
 */
authRouter.post('/login', (req, res) => {
  const validation = validateLoginInput((req.body ?? {}) as Record<string, unknown>);
  if (!validation.ok || !validation.data) {
    res.status(400).json({
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const { email, password } = validation.data;

  const row = db
    .prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
    .get(email) as DbUserRow | undefined;

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({
      error: 'Invalid email address or password.',
    });
    return;
  }

  if (row.account_status !== 'active') {
    res.status(403).json({
      error: 'This account is currently suspended. Please contact the portal administrator.',
    });
    return;
  }

  refreshUserDonorReportFreshness(row.user_id);

  const safeUser = toSafeUser(row);
  const hospital = safeUser.role === 'hospital' ? getHospitalForUser(safeUser.userId) : null;
  const token = signSessionToken(safeUser);
  setAuthCookie(res, token, req);

  res.json({
    message: 'Signed in successfully.',
    user: safeUser,
    hospital,
    token,
  });
});

/**
 * POST /api/auth/logout
 * Clears the active authentication cookie.
 */
authRouter.post('/logout', (req, res) => {
  clearAuthCookie(res, req);
  res.json({ message: 'Signed out successfully.' });
});

/**
 * GET /api/auth/me
 * Returns the live authenticated user's profile (and hospital record if role === 'hospital').
 */
authRouter.get('/me', requireAuth, (req, res) => {
  refreshUserDonorReportFreshness(req.user!.userId);
  const hospital = req.user!.role === 'hospital' ? getHospitalForUser(req.user!.userId) : null;
  res.json({ user: req.user, hospital });
});
