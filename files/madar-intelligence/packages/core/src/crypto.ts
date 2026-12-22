/**
 * تشفير كلمات المرور وتوقيع جلسات الدخول باستخدام Web Crypto.
 * يعمل في Node 20+ وفي Cloudflare Workers دون مكتبات خارجية.
 */

import { isRole, type Role } from './rbac';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const PBKDF2_ITERATIONS = 100_000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

async function derivePassword(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

/** يُرجع صيغة: pbkdf2$iterations$salt$hash (كلها base64url). */
export async function hashPassword(password: string): Promise<string> {
  if (password.length < 8) throw new Error('PASSWORD_TOO_SHORT: minimum 8 characters');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePassword(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 10_000) return false;
  try {
    const salt = fromBase64Url(parts[2]!);
    const expected = fromBase64Url(parts[3]!);
    const actual = await derivePassword(password, salt, iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// جلسات الدخول: رمز موقّع (HMAC-SHA256) بدون حالة على الخادم.
// ---------------------------------------------------------------------------

export const SESSION_COOKIE = 'madar_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 أيام

export interface SessionPayload {
  /** معرّف المستخدم */
  sub: string;
  /** معرّف مساحة العمل (tenant) */
  tid: string;
  /** الدور داخل مساحة العمل */
  role: Role;
  /** تاريخ الانتهاء (ثوانٍ منذ epoch) */
  exp: number;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

export async function signSession(payload: SessionPayload, secret: string): Promise<string> {
  if (secret.length < 16) throw new Error('AUTH_SECRET_TOO_SHORT');
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySession(
  token: string | undefined | null,
  secret: string,
  nowMs: number = Date.now(),
): Promise<SessionPayload | null> {
  if (!token || !secret || secret.length < 16) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts as [string, string];
  try {
    const key = await hmacKey(secret);
    const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)));
    const provided = fromBase64Url(sig);
    if (!timingSafeEqual(expected, provided)) return null;

    const parsed: unknown = JSON.parse(decoder.decode(fromBase64Url(body)));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const p = parsed as Record<string, unknown>;
    if (typeof p.sub !== 'string' || typeof p.tid !== 'string' || !isRole(p.role) || typeof p.exp !== 'number') {
      return null;
    }
    if (p.exp * 1000 <= nowMs) return null;
    return { sub: p.sub, tid: p.tid, role: p.role, exp: p.exp };
  } catch {
    return null;
  }
}

export function sessionExpiry(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
}
