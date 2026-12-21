import { redirect } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { requireAuth } from "@/lib/auth";

export default async function AccountPage() {
  const auth = await requireAuth();
  if (!auth.ok) redirect("/login");
  const sb = getSupabase();
  const { data: profile } = await sb
    .from("profiles")
    .select("email, role, tenant_id")
    .eq("id", auth.userId)
    .single();
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold">الحساب</h1>
      <div className="mt-4 space-y-2">
        <p>البريد: {profile?.email}</p>
        <p>الدور: {profile?.role}</p>
        <p>المؤسسة: {profile?.tenant_id}</p>
      </div>
    </div>
  );
}
