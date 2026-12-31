import { NextResponse } from "next/server";
import {
  compareWebsiteWithSheet,
  syncOrderToSheet,
} from "@/lib/sheet-sync";
import { getAuthContext } from "@/lib/supabase/auth";

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (auth.role !== "admin") {
    return NextResponse.json(
      { error: "Only Admins can run Google Sheet sync checks." },
      { status: 403 }
    );
  }

  const { report, error } = await compareWebsiteWithSheet();
  if (error || !report) {
    return NextResponse.json(
      { error: error || "Failed to check Google Sheet sync." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, report });
}

export async function POST() {
  const auth = await getAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (auth.role !== "admin") {
    return NextResponse.json(
      { error: "Only Admins can push missing orders to Google Sheet." },
      { status: 403 }
    );
  }

  const initial = await compareWebsiteWithSheet();
  if (initial.error || !initial.report) {
    return NextResponse.json(
      { error: initial.error || "Failed to compare before syncing." },
      { status: 500 }
    );
  }

  const idsToPush = [
    ...initial.report.missingOrders.map((o) => o.order_id),
    ...initial.report.mismatchedOrders.map((o) => o.order_id),
  ];

  let pushed = 0;
  let failed = 0;
  for (const id of idsToPush) {
    const res = await syncOrderToSheet(id, "admin_manual_sync");
    if (res.ok) pushed++;
    else failed++;
  }

  const afterCheck = await compareWebsiteWithSheet();
  return NextResponse.json({
    ok: true,
    pushed,
    failed,
    report: afterCheck.report ?? initial.report,
  });
}
