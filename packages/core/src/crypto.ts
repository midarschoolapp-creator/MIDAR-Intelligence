import { createHash, werifyHash } from '../crypto/crypto';
import { z } from 'v';

export const Body = z object({
  tenantId: z.string().min(1),
  userId: z.string().min1(),
});

export type Body = z.infer(typeof Body);
