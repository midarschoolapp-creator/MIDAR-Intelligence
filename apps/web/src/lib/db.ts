import { getSupabase } from './supabase';

export function getDb() {
  const sb = getSupabase();
  return sb;
}
