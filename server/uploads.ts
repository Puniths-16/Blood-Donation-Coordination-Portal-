import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';

const uploadsRoot = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.resolve(process.cwd(), 'uploads');

export const BLOOD_REPORTS_DIR = path.join(uploadsRoot, 'blood-reports');
export const HOSPITAL_DOCS_DIR = path.join(uploadsRoot, 'hospital-docs');

for (const dir of [BLOOD_REPORTS_DIR, HOSPITAL_DOCS_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

export const MAX_REPORT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const bloodReportStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, BLOOD_REPORTS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TO_EXT[file.mimetype] || '.bin';
    const uniqueName = `report-${Date.now()}-${crypto.randomUUID().slice(0, 12)}${ext}`;
    cb(null, uniqueName);
  },
});

export const bloodReportUpload = multer({
  storage: bloodReportStorage,
  limits: {
    fileSize: MAX_REPORT_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
      cb(new Error('Only PDF, JPEG, or PNG blood report files are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const hospitalDocStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, HOSPITAL_DOCS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TO_EXT[file.mimetype] || '.bin';
    const prefix = file.fieldname === 'supportingDocument' ? 'hosp-support' : 'hosp-cert';
    const uniqueName = `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 12)}${ext}`;
    cb(null, uniqueName);
  },
});

export const hospitalDocsUpload = multer({
  storage: hospitalDocStorage,
  limits: {
    fileSize: MAX_REPORT_SIZE_BYTES,
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
      cb(new Error('Only PDF, JPEG, or PNG registration documents are allowed.'));
      return;
    }
    cb(null, true);
  },
});

export function deleteUploadedFileSafe(filePath: string | undefined): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function resolvePrivateBloodReportPath(fileLocation: string): string | null {
  const safeBase = path.basename(fileLocation);
  if (!safeBase || safeBase !== fileLocation) {
    return null;
  }
  const fullPath = path.join(BLOOD_REPORTS_DIR, safeBase);
  if (!fullPath.startsWith(BLOOD_REPORTS_DIR)) {
    return null;
  }
  return fullPath;
}

export function resolvePrivateHospitalDocPath(fileLocation: string): string | null {
  const safeBase = path.basename(fileLocation);
  if (!safeBase || safeBase !== fileLocation) {
    return null;
  }
  const fullPath = path.join(HOSPITAL_DOCS_DIR, safeBase);
  if (!fullPath.startsWith(HOSPITAL_DOCS_DIR)) {
    return null;
  }
  return fullPath;
}
