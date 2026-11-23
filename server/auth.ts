import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db, type DbUserRow, type SafeUser, toSafeUser, type UserRole } from './db.ts';

export const AUTH_COOKIE_NAME = 'bdcp_session';
const TOKEN_TTL = '7d';
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface TokenPayload {
  sub: string;
  role: UserRole;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: SafeUser;
    }
  }
}

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'bdcp-incremental-dev-jwt-secret-key-2026';
}

export function signSessionToken(user: SafeUser): string {
  const payload: TokenPayload = {
    sub: user.userId,
    role: user.role,
    email: user.email,
  };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: TOKEN_TTL });
}

function isHttpsRequest(req?: Request): boolean {
  if (req) {
    const forwardedProto = req.headers['x-forwarded-proto'];
    if (req.secure || forwardedProto === 'https') return true;
  }
  return (
    process.env.NODE_ENV === 'production' ||
    (process.env.APP_URL?.startsWith('https://') ?? false)
  );
}

export function setAuthCookie(res: Response, token: string, req?: Request): void {
  const isHttps = isHttpsRequest(req);

  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    maxAge: COOKIE_MAX_AGE_MS,
    path: '/',
  });
}

export function clearAuthCookie(res: Response, req?: Request): void {
  const isHttps = isHttpsRequest(req);

  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
  });
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }

  return null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as TokenPayload;
    const row = db
      .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
      .get(decoded.sub) as DbUserRow | undefined;

    if (!row) {
      clearAuthCookie(res);
      res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
      return;
    }

    if (row.account_status !== 'active') {
      clearAuthCookie(res);
      res.status(403).json({ error: 'Your account is currently suspended. Contact the portal administrator.' });
      return;
    }

    req.user = toSafeUser(row);
    next();
  } catch {
    clearAuthCookie(res);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to access this resource.' });
      return;
    }
    next();
  };
}
