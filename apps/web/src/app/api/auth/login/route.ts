import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { z } from "zod";

const Body = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  const { email, password } = parsed.data;
  const sb = getSupabase();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return NextResponse.json({ error: error.message }, { status: 401 });
  const { data: profile } = await sb
    .from("profiles")
    .select("tenant_id, role")
    .eq("id", data.user.id)
    .single();
  if (!profile) return NextResponse.json({ error: "profile not found" }, { status: 404 });
  return NextResponse.json({
    session: data.session,
    user: { id: data.user.id, email: data.user.email },
    profile,
  });
}
