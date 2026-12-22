import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  sessionExpiry,
  type SessionPayload,
} from './crypto';

const SECRET = 'test-secret-that-is-long-enough-123456';

async function makeToken(overrides: Partial<SessionPayload> = {}) {
  const payload: SessionPayload = {
    sub: 'user-1',
    tid: 'tenant-1',
    role: 'analyst',
    exp: sessionExpiry(),
    ...overrides,
  };
  return signSession(payload, SECRET);
}

test('تجزئة كلمة المرور والتحقق منها', async () => {
  const stored = await hashPassword('correct-horse-battery');
  assert.match(stored, /^pbkdf2\$100000\$/);
  assert.equal(await verifyPassword('correct-horse-battery', stored), true);
  assert.equal(await verifyPassword('wrong-password-123', stored), false);
});

test('كلمتان متشابهتان لهما تجزئتان مختلفتان (salt عشوائي)', async () => {
  const a = await hashPassword('same-password-1');
  const b = await hashPassword('same-password-1');
  assert.notEqual(a, b);
});

test('رفض كلمة مرور قصيرة أو صيغة مخزنة تالفة', async () => {
  await assert.rejects(() => hashPassword('short'), /PASSWORD_TOO_SHORT/);
  assert.equal(await verifyPassword('anything-long', 'not-a-valid-format'), false);
});

test('توقيع الجلسة والتحقق منها', async () => {
  const token = await makeToken();
  const session = await verifySession(token, SECRET);
  assert.ok(session);
  assert.equal(session.sub, 'user-1');
  assert.equal(session.tid, 'tenant-1');
  assert.equal(session.role, 'analyst');
});

test('رفض جلسة منتهية أو مؤقتة أو بمفتاح خاطئ', async () => {
  const expired = await makeToken({ exp: Math.floor(Date.now() / 1000) - 10 });
  assert.equal(await verifySession(expired, SECRET), null);

  const valid = await makeToken();
  assert.equal(await verifySession(valid, 'another-secret-that-is-long-enough'), null);
  assert.equal(await verifySession('not.a.token', SECRET), null);
  assert.equal(await verifySession(undefined, SECRET), null);

  const tampered = `${valid.split('.')[0]}.AAAA`;
  assert.equal(await verifySession(tampered, SECRET), null);
});
