import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { requireOwner } from "@/lib/auth";
import { z } from "zod";

const Body = z.object({
  sourceId: z.string().uuid(),
});

export async function POST(req: Request) {
  const auth = await requireOwner(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  const { sourceId } = parsed.data;
  const sb = getSupabase();
  const { error } = await sb.rpc("run_source", { p_source_id: sourceId });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
