import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../db/database.ts';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface AuthenticatedUser {
  user_id: string;
  email: string;
  name: string;
  session_id: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

interface TokenPayload {
  sid: string;
  uid: string;
  email: string;
  name: string;
  iat: number;
  exp: number;
}

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_KEY;
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionForUser(user: {
  user_id: string;
  email: string;
  name: string;
}): { token: string; expires_at: number } {
  const db = getDb();
  const sessionId = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  db.prepare(
    'INSERT INTO sessions (session_id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(sessionId, user.user_id, expiresAt, new Date(now).toISOString());

  const payload: TokenPayload = {
    sid: sessionId,
    uid: user.user_id,
    email: user.email,
    name: user.name,
    iat: now,
    exp: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);

  return {
    token: `${payloadB64}.${sig}`,
    expires_at: expiresAt,
  };
}

export function verifyBearerToken(rawHeader: string | undefined): AuthenticatedUser | null {
  if (!rawHeader || typeof rawHeader !== 'string') return null;
  const match = rawHeader.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  if (!match) return null;

  const [payloadB64, providedSig] = match[1].split('.');
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signPayload(payloadB64);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  let payload: TokenPayload;
  try {
    payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as TokenPayload;
  } catch {
    return null;
  }

  if (
    !payload ||
    typeof payload.sid !== 'string' ||
    typeof payload.uid !== 'string' ||
    typeof payload.exp !== 'number' ||
    payload.exp <= Date.now()
  ) {
    return null;
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.session_id, s.expires_at, u.user_id, u.email, u.name
       FROM sessions s
       JOIN users u ON u.user_id = s.user_id
       WHERE s.session_id = ? AND s.user_id = ?`
    )
    .get(payload.sid, payload.uid) as
    | {
        session_id: string;
        expires_at: number;
        user_id: string;
        email: string;
        name: string;
      }
    | undefined;

  if (!row || Number(row.expires_at) <= Date.now()) {
    return null;
  }

  return {
    user_id: row.user_id,
    email: row.email,
    name: row.name,
    session_id: row.session_id,
  };
}

export function revokeSession(sessionId: string): void {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE session_id = ?').run(sessionId);
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const user = verifyBearerToken(req.header('authorization'));
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  next();
}

export function verifyAdminResetSecret(providedSecret: string | undefined): boolean {
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  const configured = process.env.ADMIN_RESET_SECRET?.trim() ?? '';
  if (!configured || !providedSecret) {
    return false;
  }
  const a = Buffer.from(providedSecret.trim(), 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}
