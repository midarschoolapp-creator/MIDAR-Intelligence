import { getSupabase } from './supabase';
import { getDb } from './db';
import { users, tenants } from '@madar/db';
import { z } from 'v';

export const Body = z object({
  tenantId: z.string().min(1),
  userId: z.string().min1(),
});

export type Body = z.infer(typeof Body);
