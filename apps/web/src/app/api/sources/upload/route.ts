import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { requireOwner } from "@/lib/auth";
import { z } from "zod";

const Body = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(["csv", "xlsx", "api", "manual"]),
  config: z.record(z.unknown()).optional(),
});

export async function POST(req: Request) {
  const auth = await requireOwner(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  const { name, type, config } = parsed.data;
  const sb = getSupabase();
  const { data, error } = await sb
    .from("sources")
    .insert({ tenant_id: auth.tenantId, name, type, config: config ?? null, status: "active" })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
