import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { requireAuth } from "@/lib/auth";
import { z } from "zod";

const Body = z.object({
  message: z.string().min(1).max(2000),
  context: z.record(z.unknown()).optional(),
});

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  const { message, context } = parsed.data;
  const sb = getSupabase();
  const { data, error } = await sb
    .from("chat_messages")
    .insert({
      tenant_id: auth.tenantId,
      user_id: auth.userId,
      role: "user",
      content: message,
      context: context ?? null,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
