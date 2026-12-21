import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { requireOwner } from "@/lib/auth";
import { z } from "zod";

const Body = z.object({
  approvalId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  note: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  const auth = await requireOwner(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  const { approvalId, decision, note } = parsed.data;
  const sb = getSupabase();
  const { error } = await sb.rpc("decide_approval", {
    p_approval_id: approvalId,
    p_decision: decision,
    p_note: note ?? null,
    p_decided_by: auth.userId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
