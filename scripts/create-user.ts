import { getSupabase } from '../apps/web/src/lib/supabase';

export async function createUser(email: string, password: string) {
  const sb = getSupabase();
  const { data, error } = await sb.auth.signUp({ email, password });
  return { data, error };
}
