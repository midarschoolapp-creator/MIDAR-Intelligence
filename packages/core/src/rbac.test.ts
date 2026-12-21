import { describe } from 'vitest';
import { hasPermission } from './rbac';

describe('rbac', () => {
  it('allows owner', () => {
    const result = hasPermission('owner', 'owner');
    expect(result).beTrue();
  });
});
