import { NextResponse } from "next/server";
import { isCloudinaryUrl, signCloudinaryUrl } from "@/lib/cloudinary";
import { SCREENSHOT_BUCKET } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthContext } from "@/lib/supabase/auth";

const KIND_TO_COLUMN: Record<string, string> = {
  order: "order_id_screenshot_path",
  delivered: "delivered_screenshot_path",
  review: "live_review_screenshot_path",
  "seller-feedback": "seller_feedback_screenshot_path",
};

/**
 * Protected screenshot viewer used in Google Sheets & Admin/Employee portals.
 * ONLY logged-in Admin and Employee accounts can view these URLs.
 * - Not logged in -> redirects to /login
 * - Logged in as Buyer -> 403 Forbidden
 * - Logged in as Admin or Employee -> streams image securely from Cloudinary (or legacy Supabase Storage)
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ orderId: string; kind: string }> }
) {
  const { orderId, kind } = await context.params;
  const column = KIND_TO_COLUMN[kind];

  if (!orderId || !column) {
    return NextResponse.json(
      { error: "Invalid screenshot link." },
      { status: 400 }
    );
  }

  const auth = await getAuthContext();
  if (!auth) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  if (auth.role !== "admin" && auth.role !== "employee") {
    return NextResponse.json(
      {
        error:
          "Access denied. Only Admin and Employee accounts can view order screenshots.",
      },
      { status: 403 }
    );
  }

  const adminSupabase = createAdminClient();
  const { data: order, error } = await adminSupabase
    .from("orders")
    .select(column)
    .eq("id", orderId)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json(
      { error: "Order not found." },
      { status: 404 }
    );
  }

  const storedPath = (order as unknown as Record<string, string | null>)[column];
  if (!storedPath) {
    return NextResponse.json(
      { error: "No screenshot uploaded for this field." },
      { status: 404 }
    );
  }

  let fetchUrl: string | null = null;
  if (isCloudinaryUrl(storedPath)) {
    fetchUrl = signCloudinaryUrl(storedPath);
  } else {
    const { data: signed } = await adminSupabase.storage
      .from(SCREENSHOT_BUCKET)
      .createSignedUrl(storedPath, 60);
    fetchUrl = signed?.signedUrl ?? null;
  }

  if (!fetchUrl) {
    return NextResponse.json(
      { error: "Unable to resolve screenshot URL." },
      { status: 500 }
    );
  }

  const upstream = await fetch(fetchUrl);
  if (!upstream.ok) {
    return NextResponse.json(
      { error: "Failed to load screenshot." },
      { status: 502 }
    );
  }

  const contentType = upstream.headers.get("content-type") || "image/jpeg";
  const body = await upstream.arrayBuffer();

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": `inline; filename="${orderId}-${kind}.jpg"`,
    },
  });
}
