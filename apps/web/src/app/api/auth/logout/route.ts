import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

export async function POST(req: Request) {
  const auth = req.headers.get("authorization");
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sb = getSupabase();
  await sb.auth.signOut();
  return NextResponse.json({ ok: true });
}
