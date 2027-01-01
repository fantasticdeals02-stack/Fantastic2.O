import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const SHEET_SYNC_DELAY_MS = 5000;

export interface SheetOrderPayload {
  order_id: string;
  submitted_at: string;
  status: string;
  is_paid: boolean;
  paid_at: string;
  buyer_name: string;
  buyer_email: string;
  profile_name: string;
  contact_number: string;
  asin: string;
  brand: string;
  product_ordered: string;
  product_wanted: string;
  platform: string;
  deal_type: string;
  deliverables: string;
  manager: string;
  order_amount: number;
  order_number: string;
  order_link: string;
  order_screenshot_url: string;
  approved_at: string;
  phase2_submitted_at: string;
  live_review_link: string;
  delivered_screenshot_url: string;
  review_screenshot_url: string;
  seller_feedback_screenshot_url: string;
  completed_at: string;
  rejected_phase: number | "";
  rejected_at: string;
  rejection_note: string;
  expires_at: string;
}

export interface SheetSyncMismatch {
  order_id: string;
  asin: string;
  brand: string;
  buyer_name: string;
  status: string;
  diffs: string[];
}

export interface SheetSyncReport {
  checkedAt: string;
  websiteTotal: number;
  sheetTotal: number;
  matchedCount: number;
  missingOrders: Array<{
    order_id: string;
    asin: string;
    brand: string;
    buyer_name: string;
    status: string;
  }>;
  mismatchedOrders: SheetSyncMismatch[];
  sheetOnlyCount: number;
}

function getAppBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configured && !configured.includes("localhost") && !configured.includes("127.0.0.1")) {
    return configured;
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  return "https://fantastic2-o.vercel.app";
}

function buildProtectedScreenshotUrl(
  orderId: string,
  kind: "order" | "delivered" | "review" | "seller-feedback",
  storedPath: string | null | undefined
): string {
  if (!storedPath || !storedPath.trim()) return "";
  return `${getAppBaseUrl()}/api/screenshots/${orderId}/${kind}`;
}

function getStatusLabel(row: any): string {
  if (row.is_paid) return "Paid";
  if (row.status === "rejected") {
    return row.rejected_phase === 2 ? "Phase 2 Rejected" : "Phase 1 Rejected";
  }
  if (row.status === "completed") return "Phase 2 Approved";
  if (row.status === "approved") {
    return row.phase2_submitted_at ? "Phase 2 Submitted" : "Phase 1 Approved";
  }
  return "Phase 1 Pending";
}

function mapRowToSheetPayload(
  r: any,
  profile: { full_name?: string | null; email?: string | null } | null
): SheetOrderPayload {
  return {
    order_id: r.id,
    submitted_at: r.submitted_at ?? "",
    status: getStatusLabel(r),
    is_paid: Boolean(r.is_paid),
    paid_at: r.paid_at ?? "",
    buyer_name: profile?.full_name ?? "",
    buyer_email: profile?.email ?? "",
    profile_name: r.profile_name ?? "",
    contact_number: r.contact_number ?? "",
    asin: r.asin_orders?.asin ?? "",
    brand: r.brands?.name ?? "",
    product_ordered: r.product_ordered?.name ?? "",
    product_wanted: r.product_wanted?.name ?? "",
    platform: r.platform?.label ?? "",
    deal_type: r.deal_type?.label ?? "",
    deliverables: r.deliverables ?? "",
    manager: r.manager?.label ?? "",
    order_amount: Number(r.order_amount ?? 0),
    order_number: r.order_number ?? "",
    order_link: r.order_link ?? "",
    order_screenshot_url: buildProtectedScreenshotUrl(
      r.id,
      "order",
      r.order_id_screenshot_path
    ),
    approved_at: r.approved_at ?? "",
    phase2_submitted_at: r.phase2_submitted_at ?? "",
    live_review_link: r.live_review_link ?? "",
    delivered_screenshot_url: buildProtectedScreenshotUrl(
      r.id,
      "delivered",
      r.delivered_screenshot_path
    ),
    review_screenshot_url: buildProtectedScreenshotUrl(
      r.id,
      "review",
      r.live_review_screenshot_path
    ),
    seller_feedback_screenshot_url: buildProtectedScreenshotUrl(
      r.id,
      "seller-feedback",
      r.seller_feedback_screenshot_path
    ),
    completed_at: r.completed_at ?? "",
    rejected_phase: r.rejected_phase ?? "",
    rejected_at: r.rejected_at ?? "",
    rejection_note: r.rejection_note ?? "",
    expires_at: r.expires_at ?? "",
  };
}

async function postToSheet(
  payload: Record<string, unknown>,
  timeoutMs = 15000
): Promise<{ ok: boolean; data?: any; error?: string }> {
  const url = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  const secret = process.env.GOOGLE_SHEET_SECRET;
  if (!url || !secret) {
    return { ok: false, error: "Google Sheet webhook is not configured." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, ...payload }),
      redirect: "follow",
      signal: controller.signal,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: `Unexpected sheet response (HTTP ${res.status}).`,
      };
    }
    if (!res.ok || !json?.ok) {
      return {
        ok: false,
        error: json?.error || `Sheet sync failed (HTTP ${res.status}).`,
      };
    }
    return { ok: true, data: json };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Sheet request failed.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Server-only Google Sheet sync. Push-only (never deletes anything from sheet).
 */
export async function syncOrderToSheet(
  orderId: string,
  event: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const adminSupabase = createAdminClient();
    const { data: row } = await adminSupabase
      .from("orders")
      .select(
        "*, asin_orders(asin), brands(name), product_ordered:products!product_ordered_id(name), product_wanted:products!product_wanted_id(name), platform:form_options!platform_id(label), deal_type:form_options!deal_type_id(label), manager:form_options!manager_id(label)"
      )
      .eq("id", orderId)
      .maybeSingle();

    if (!row) return { ok: false, error: "Order not found." };
    const r = row as any;

    const { data: profile } = await adminSupabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", r.buyer_id)
      .maybeSingle();

    return await postToSheet({
      action: "upsert",
      event,
      order: mapRowToSheetPayload(r, profile),
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Sheet sync failed.",
    };
  }
}

/**
 * Schedules a non-blocking push to Google Sheets after 5 seconds using Next.js `after()`
 * so UI actions stay instant and DB writes/triggers settle before syncing.
 */
export function scheduleOrderSheetSync(
  orderId: string,
  event: string,
  delayMs = SHEET_SYNC_DELAY_MS
): void {
  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await syncOrderToSheet(orderId, event);
  });
}

function normStr(val: unknown): string {
  return String(val ?? "").trim();
}

function normNum(val: unknown): string {
  const n = Number(val);
  return Number.isFinite(n) ? String(n) : normStr(val);
}

/**
 * Admin-only backup audit: compares every order in Supabase one-by-one against
 * the Google Sheet rows. Never modifies or deletes anything in the sheet.
 */
export async function compareWebsiteWithSheet(): Promise<{
  report?: SheetSyncReport;
  error?: string;
}> {
  const sheetRes = await postToSheet({ action: "list" }, 20000);
  if (!sheetRes.ok) {
    return { error: sheetRes.error || "Failed to read rows from Google Sheet." };
  }

  const sheetRows: Array<Record<string, unknown>> = Array.isArray(
    sheetRes.data?.rows
  )
    ? sheetRes.data.rows
    : [];

  const sheetById = new Map<string, Record<string, unknown>>();
  for (const row of sheetRows) {
    const id = normStr(row["system order id"]);
    if (id) sheetById.set(id, row);
  }

  const adminSupabase = createAdminClient();
  const [{ data: orders, error: ordersErr }, { data: profiles }] =
    await Promise.all([
      adminSupabase
        .from("orders")
        .select(
          "*, asin_orders(asin), brands(name), product_ordered:products!product_ordered_id(name), product_wanted:products!product_wanted_id(name), platform:form_options!platform_id(label), deal_type:form_options!deal_type_id(label), manager:form_options!manager_id(label)"
        )
        .order("submitted_at", { ascending: false }),
      adminSupabase.from("profiles").select("id, full_name, email"),
    ]);

  if (ordersErr) {
    return { error: `Failed to load website orders: ${ordersErr.message}` };
  }

  const profileMap = new Map<
    string,
    { full_name?: string | null; email?: string | null }
  >();
  for (const p of (profiles ?? []) as any[]) {
    profileMap.set(p.id, { full_name: p.full_name, email: p.email });
  }

  const websiteOrders = ((orders ?? []) as any[]).map((r) =>
    mapRowToSheetPayload(r, profileMap.get(r.buyer_id) ?? null)
  );
  const websiteIdSet = new Set(websiteOrders.map((o) => o.order_id));

  const missingOrders: SheetSyncReport["missingOrders"] = [];
  const mismatchedOrders: SheetSyncMismatch[] = [];
  let matchedCount = 0;

  for (const o of websiteOrders) {
    const s = sheetById.get(o.order_id);
    if (!s) {
      missingOrders.push({
        order_id: o.order_id,
        asin: o.asin,
        brand: o.brand,
        buyer_name: o.buyer_name || o.profile_name,
        status: o.status,
      });
      continue;
    }

    const diffs: string[] = [];
    const check = (label: string, expected: string, actual: string) => {
      if (expected !== actual) {
        diffs.push(
          `${label}: site "${expected || "—"}" vs sheet "${actual || "—"}"`
        );
      }
    };

    check("Status", normStr(o.status), normStr(s["status"]));
    check("Paid", o.is_paid ? "Yes" : "No", normStr(s["paid"]) || "No");
    check("ASIN", normStr(o.asin), normStr(s["asin"]));
    check("Brand", normStr(o.brand), normStr(s["brand"]));
    check("Amount", normNum(o.order_amount), normNum(s["order amount (inr)"]));
    check(
      "Order ID",
      normStr(o.order_number),
      normStr(s["order id (platform)"])
    );
    check("Deliverables", normStr(o.deliverables), normStr(s["deliverables"]));
    check("Manager", normStr(o.manager), normStr(s["manager"]));
    check(
      "Live Review Link",
      normStr(o.live_review_link),
      normStr(s["live review link"])
    );
    check(
      "Rejection Note",
      normStr(o.rejection_note),
      normStr(s["rejection note"])
    );
    check(
      "Order Screenshot",
      normStr(o.order_screenshot_url),
      normStr(s["order screenshot url"])
    );
    check(
      "Delivered Screenshot",
      normStr(o.delivered_screenshot_url),
      normStr(s["delivered screenshot url"])
    );
    check(
      "Review Screenshot",
      normStr(o.review_screenshot_url),
      normStr(s["review screenshot url"])
    );
    check(
      "Seller Feedback Screenshot",
      normStr(o.seller_feedback_screenshot_url),
      normStr(s["seller feedback screenshot url"])
    );

    if (diffs.length > 0) {
      mismatchedOrders.push({
        order_id: o.order_id,
        asin: o.asin,
        brand: o.brand,
        buyer_name: o.buyer_name || o.profile_name,
        status: o.status,
        diffs,
      });
    } else {
      matchedCount++;
    }
  }

  let sheetOnlyCount = 0;
  for (const id of sheetById.keys()) {
    if (!websiteIdSet.has(id)) {
      sheetOnlyCount++;
    }
  }

  return {
    report: {
      checkedAt: new Date().toISOString(),
      websiteTotal: websiteOrders.length,
      sheetTotal: sheetById.size,
      matchedCount,
      missingOrders,
      mismatchedOrders,
      sheetOnlyCount,
    },
  };
}
