/**
 * الصلاحيات والأدوار — Madar Intelligence
 * كل دور يحصل على قائمة صلاحيات محددة. الفحص يتم دائمًا في الخادم قبل تنفيذ أي عملية.
 */

export const ROLES = ['owner', 'admin', 'analyst', 'sales', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'المالك',
  admin: 'المدير',
  analyst: 'المحلل',
  sales: 'المبيعات',
  viewer: 'مشاهد',
};

export const PERMISSIONS = [
  'dashboard:read',
  'organizations:read',
  'organizations:write',
  'leads:read',
  'leads:write',
  'outreach:draft',
  'outreach:send',
  'approvals:decide',
  'agents:run',
  'sources:manage',
  'reports:read',
  'users:manage',
  'settings:manage',
  'audit:read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** مصفوفة الصلاحيات لكل دور. مصدر الحقيقة الوحيد. */
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: PERMISSIONS,
  admin: PERMISSIONS.filter((p) => p !== 'settings:manage' && p !== 'users:manage'),
  analyst: [
    'dashboard:read',
    'organizations:read',
    'organizations:write',
    'leads:read',
    'agents:run',
    'sources:manage',
    'reports:read',
  ],
  sales: [
    'dashboard:read',
    'organizations:read',
    'leads:read',
    'leads:write',
    'outreach:draft',
    'outreach:send',
    'reports:read',
  ],
  viewer: ['dashboard:read', 'organizations:read', 'leads:read', 'reports:read'],
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

export function permissionsFor(role: Role): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** يرمي خطأ عند عدم توفر الصلاحية. تُستخدم في الخادم فقط. */
export function assertCan(role: Role, permission: Permission): void {
  if (!can(role, permission)) {
    throw new Error(`PERMISSION_DENIED: role "${role}" lacks "${permission}"`);
  }
}
