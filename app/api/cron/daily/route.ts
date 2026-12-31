import { NextResponse } from "next/server";
import {
  isEmailConfigured,
  sendExpiryBackupReminderEmail,
  sendPhase2ReminderEmail,
} from "@/lib/email";
import { deleteFromCloudinary, isCloudinaryUrl } from "@/lib/cloudinary";
import { SCREENSHOT_BUCKET } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    // Require CRON_SECRET in production; allow local dev if unset
    return process.env.NODE_ENV !== "production";
  }
  const authHeader = request.headers.get("authorization");
  return authHeader === `Bearer ${secret}`;
}

async function runDailyJobs() {
  const adminSupabase = createAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const twentyDaysAgoIso = new Date(
    now.getTime() - 20 * 24 * 60 * 60 * 1000
  ).toISOString();

  // -------------------------------------------------------------------------
  // 1. 20-Day Phase 2 Reminder Emails
  // -------------------------------------------------------------------------
  let remindersSent = 0;
  let remindersFailed = 0;
  const reminderErrors: string[] = [];

  const { data: overdueOrders, error: reminderQueryErr } = await adminSupabase
    .from("orders")
    .select(
      "id, buyer_id, submitted_at, asin_orders(asin), brands(name), product_wanted:products!product_wanted_id(name)"
    )
    .in("status", ["pending", "approved"])
    .is("phase2_submitted_at", null)
    .is("phase2_reminder_sent_at", null)
    .lte("submitted_at", twentyDaysAgoIso);

  if (reminderQueryErr) {
    reminderErrors.push(`Query error: ${reminderQueryErr.message}`);
  } else if (overdueOrders && overdueOrders.length > 0 && isEmailConfigured()) {
    const buyerIds = Array.from(
      new Set(overdueOrders.map((o: any) => o.buyer_id).filter(Boolean))
    );

    const profileMap = new Map<
      string,
      { email: string | null; full_name: string | null }
    >();

    if (buyerIds.length > 0) {
      const { data: profiles } = await adminSupabase
        .from("profiles")
        .select("id, email, full_name")
        .in("id", buyerIds);

      for (const p of (profiles ?? []) as any[]) {
        profileMap.set(p.id, {
          email: p.email ?? null,
          full_name: p.full_name ?? null,
        });
      }
    }

    for (const order of overdueOrders as any[]) {
      const profile = profileMap.get(order.buyer_id);
      let toEmail = profile?.email ?? null;

      if (!toEmail) {
        const { data: authUser } = await adminSupabase.auth.admin.getUserById(
          order.buyer_id
        );
        toEmail = authUser?.user?.email ?? null;
      }

      if (!toEmail) {
        remindersFailed++;
        reminderErrors.push(`No email for buyer ${order.buyer_id}`);
        continue;
      }

      const sendRes = await sendPhase2ReminderEmail({
        toEmail,
        buyerName: profile?.full_name ?? null,
        orderId: order.id,
        asin: order.asin_orders?.asin ?? "—",
        brandName: order.brands?.name ?? "—",
        productName: order.product_wanted?.name ?? "—",
      });

      if (sendRes.ok) {
        await adminSupabase
          .from("orders")
          .update({ phase2_reminder_sent_at: nowIso })
          .eq("id", order.id);
        remindersSent++;
      } else {
        remindersFailed++;
        if (sendRes.error) {
          reminderErrors.push(`Order ${order.id}: ${sendRes.error}`);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 2. 7-Day Pre-Cleanup Backup Reminder to Admins (before 120-day erasure)
  // =========================================================================
  let backupRemindersSent = 0;
  const in7DaysIso = new Date(
    now.getTime() + 7 * 24 * 60 * 60 * 1000
  ).toISOString();

  if (isEmailConfigured()) {
    const { data: soonExpiring, error: soonErr } = await adminSupabase
      .from("orders")
      .select("id, expires_at")
      .gt("expires_at", nowIso)
      .lte("expires_at", in7DaysIso)
      .is("expiry_backup_reminder_sent_at", null)
      .order("expires_at", { ascending: true });

    if (!soonErr && soonExpiring && soonExpiring.length > 0) {
      const { data: admins } = await adminSupabase
        .from("profiles")
        .select("email, full_name")
        .eq("role", "admin");

      const earliestDate = new Date(
        (soonExpiring[0] as any).expires_at
      ).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });

      let anyAdminNotified = false;
      for (const admin of (admins ?? []) as any[]) {
        if (!admin.email) continue;
        const emailRes = await sendExpiryBackupReminderEmail({
          toEmail: admin.email,
          adminName: admin.full_name,
          expiringCount: soonExpiring.length,
          earliestExpiryDate: earliestDate,
        });
        if (emailRes.ok) {
          backupRemindersSent++;
          anyAdminNotified = true;
        } else {
          reminderErrors.push(
            `Admin backup reminder (${admin.email}): ${emailRes.error}`
          );
        }
      }

      if (anyAdminNotified) {
        const notifiedIds = soonExpiring.map((o: any) => o.id);
        await adminSupabase
          .from("orders")
          .update({ expiry_backup_reminder_sent_at: nowIso })
          .in("id", notifiedIds);
      }
    }
  }

  // =========================================================================
  // 3. Auto-Deletion Disabled Globally (6-Month Retention Window)
  //    Orders, Cloudinary screenshots, and Google Sheet rows are NEVER
  //    auto-deleted. Admins receive the 7-day advance reminder above to
  //    download offline Excel (.xlsx) backups anytime.
  // =========================================================================
  return {
    ok: reminderErrors.length === 0,
    ranAt: nowIso,
    remindersSent,
    remindersFailed,
    backupRemindersSent,
    expiredOrdersDeleted: 0,
    screenshotsDeleted: 0,
    autoDeletionEnabled: false,
    ...(reminderErrors.length > 0 ? { reminderErrors } : {}),
  };
}

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runDailyJobs();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Cron job failed.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
