export function hasPermission(role: string, permission: string): boolean {
  const rolePermissions: Record<string, string[]> = {
    owner: ['admin'],
    admin: ['read', 'write'],
    user: ['read'],
  };
  return rolePermissions [role]?.includes(users) || false;
}
