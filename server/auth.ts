import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  db,
  getOrCreatePortalSecret,
  toSafeUser,
  type DbUserRow,
  type SafeUser,
  type UserRole,
} from './db.ts';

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

let cachedJwtSecret: string | null = null;

function getJwtSecret(): string {
  if (cachedJwtSecret) return cachedJwtSecret;

  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16 && !envSecret.startsWith('CHANGE_ME')) {
    cachedJwtSecret = envSecret;
    return cachedJwtSecret;
  }

  // Zero-config self-setup: generate & persist a unique random secret per deployment
  cachedJwtSecret = getOrCreatePortalSecret('jwt_signing_secret');
  return cachedJwtSecret;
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
    const proto = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
    if (req.secure || proto?.split(',')[0]?.trim() === 'https') return true;
    return false;
  }
  return process.env.APP_URL?.startsWith('https://') ?? false;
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
      clearAuthCookie(res, req);
      res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
      return;
    }

    if (row.account_status !== 'active') {
      clearAuthCookie(res, req);
      res.status(403).json({ error: 'Your account is currently suspended. Contact the portal administrator.' });
      return;
    }

    req.user = toSafeUser(row);
    next();
  } catch {
    clearAuthCookie(res, req);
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
