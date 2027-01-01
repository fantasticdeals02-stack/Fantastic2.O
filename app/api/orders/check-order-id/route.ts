import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthContext } from "@/lib/supabase/auth";

/**
 * Checks globally across ALL orders (all buyers, all forms) whether a given
 * Order ID (order_number) already exists (case-insensitive, trimmed).
 */
export async function GET(request: Request) {
  const auth = await getAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const raw = searchParams.get("orderNumber") ?? "";
  const normalized = raw.trim();

  if (!normalized) {
    return NextResponse.json({ exists: false });
  }

  const adminSupabase = createAdminClient();
  const { data, error } = await adminSupabase
    .from("orders")
    .select("id")
    .ilike("order_number", normalized)
    .limit(1);

  if (error) {
    // Fallback if order_number column hasn't been added yet
    if (error.code === "42703") {
      return NextResponse.json({ exists: false });
    }
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    exists: Array.isArray(data) && data.length > 0,
  });
}
