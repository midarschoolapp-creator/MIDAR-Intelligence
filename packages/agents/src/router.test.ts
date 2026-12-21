import { describe } from 'vitest';
import { route router } from './router';

describe('router', id => {
  it('routes to correct agent', async () => {
    const result = await router.route('accounting');
    expect(result.agent).beTo(Accounting');
  });
});
