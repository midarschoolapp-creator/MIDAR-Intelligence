import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, PERMISSIONS, can, isRole, permissionsFor, assertCan } from './rbac';

test('المالك يملك كل الصلاحيات', () => {
  for (const p of PERMISSIONS) assert.equal(can('owner', p), true, p);
});

test('المدير لا يدير إعدادات المنصة والمستخدمين', () => {
  assert.equal(can('admin', 'settings:manage'), false);
  assert.equal(can('admin', 'users:manage'), false);
  assert.equal(can('admin', 'leads:write'), true);
  assert.equal(can('admin', 'approvals:decide'), true);
});

test('المحلل يقرأ ويشغّل الوكلاء ولا يرسل تواصلًا', () => {
  assert.equal(can('analyst', 'agents:run'), true);
  assert.equal(can('analyst', 'organizations:write'), true);
  assert.equal(can('analyst', 'outreach:send'), false);
  assert.equal(can('analyst', 'users:manage'), false);
});

test('المبيعات يجهّز ويرسل التواصل ولا يدير الإعدادات', () => {
  assert.equal(can('sales', 'outreach:draft'), true);
  assert.equal(can('sales', 'outreach:send'), true);
  assert.equal(can('sales', 'leads:write'), true);
  assert.equal(can('sales', 'settings:manage'), false);
  assert.equal(can('sales', 'agents:run'), false);
});

test('المشاهد للقراءة فقط', () => {
  const readOnly = permissionsFor('viewer');
  for (const p of readOnly) assert.ok(p.endsWith(':read'));
  assert.equal(can('viewer', 'organizations:write'), false);
  assert.equal(can('viewer', 'outreach:draft'), false);
});

test('كل الأدوار معرّفة ولها صلاحيات', () => {
  for (const role of ROLES) assert.ok(permissionsFor(role).length > 0, role);
});

test('isRole يرفض القيم غير المعروفة', () => {
  assert.equal(isRole('owner'), true);
  assert.equal(isRole('superadmin'), false);
  assert.equal(isRole(null), false);
});

test('assertCan يرمي خطأ عند رفض الصلاحية', () => {
  assert.throws(() => assertCan('viewer', 'leads:write'), /PERMISSION_DENIED/);
  assert.doesNotThrow(() => assertCan('sales', 'leads:write'));
});
