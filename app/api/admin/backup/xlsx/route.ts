import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import {
  isCloudinaryUrl,
  signCloudinaryJpegThumbnailUrl,
  signCloudinaryUrl,
} from "@/lib/cloudinary";
import { SCREENSHOT_BUCKET } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthContext } from "@/lib/supabase/auth";

export const maxDuration = 60;

function formatIst(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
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

async function fetchImageForExcel(
  adminSupabase: ReturnType<typeof createAdminClient>,
  storedPath: string | null | undefined
): Promise<{ base64: string; extension: "jpeg" | "png" } | null> {
  if (!storedPath || !storedPath.trim()) return null;

  try {
    let url: string | null = null;
    if (isCloudinaryUrl(storedPath)) {
      url =
        signCloudinaryJpegThumbnailUrl(storedPath) ||
        signCloudinaryUrl(storedPath);
    } else {
      const { data } = await adminSupabase.storage
        .from(SCREENSHOT_BUCKET)
        .createSignedUrl(storedPath, 60);
      url = data?.signedUrl ?? null;
    }

    if (!url) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;

      const arrBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (buf.length < 12) return null;

      // Detect image format from magic bytes
      const isPng =
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47;
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
      if (!isPng && !isJpeg) return null;

      return {
        base64: buf.toString("base64"),
        extension: isPng ? "png" : "jpeg",
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

/**
 * Admin-only offline Excel (.xlsx) backup with ALL order data AND embedded
 * screenshots directly inside cells (no external URLs/links required!).
 * Query param: ?scope=expiring (<=7 days to cleanup) or ?scope=all (default).
 */
export async function GET(request: Request) {
  const auth = await getAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (auth.role !== "admin") {
    return NextResponse.json(
      { error: "Only Admins can download offline backups." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope") === "expiring" ? "expiring" : "all";

  const adminSupabase = createAdminClient();
  let query = adminSupabase
    .from("orders")
    .select(
      "*, asin_orders(asin), brands(name), product_ordered:products!product_ordered_id(name), product_wanted:products!product_wanted_id(name), platform:form_options!platform_id(label), deal_type:form_options!deal_type_id(label), manager:form_options!manager_id(label)"
    )
    .order("submitted_at", { ascending: false });

  if (scope === "expiring") {
    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    query = query
      .not("expires_at", "is", null)
      .lte("expires_at", in7Days.toISOString());
  }

  const [{ data: orders, error: ordersErr }, { data: profiles }] =
    await Promise.all([
      query,
      adminSupabase.from("profiles").select("id, full_name, email"),
    ]);

  if (ordersErr) {
    return NextResponse.json(
      { error: `Failed to fetch orders: ${ordersErr.message}` },
      { status: 500 }
    );
  }

  const profileMap = new Map<
    string,
    { full_name?: string | null; email?: string | null }
  >();
  for (const p of (profiles ?? []) as any[]) {
    profileMap.set(p.id, { full_name: p.full_name, email: p.email });
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Fantastic 2.0";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Orders Backup", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Date Created", key: "submitted_at", width: 20 },
    { header: "Status", key: "status", width: 18 },
    { header: "Paid", key: "paid", width: 10 },
    { header: "Paid At", key: "paid_at", width: 20 },
    { header: "Buyer Name", key: "buyer_name", width: 20 },
    { header: "Buyer Email", key: "buyer_email", width: 26 },
    { header: "Profile Name", key: "profile_name", width: 20 },
    { header: "Contact Number", key: "contact_number", width: 16 },
    { header: "ASIN", key: "asin", width: 16 },
    { header: "Brand", key: "brand", width: 18 },
    { header: "Product Ordered", key: "product_ordered", width: 24 },
    { header: "Product Wanted", key: "product_wanted", width: 24 },
    { header: "Platform", key: "platform", width: 14 },
    { header: "Deal Type", key: "deal_type", width: 16 },
    { header: "Deliverables", key: "deliverables", width: 15 },
    { header: "Manager", key: "manager", width: 22 },
    { header: "Amount (INR)", key: "order_amount", width: 15 },
    { header: "Platform Order ID", key: "order_number", width: 22 },
    { header: "Order Link", key: "order_link", width: 28 },
    { header: "Order Screenshot", key: "img_order", width: 22 },
    { header: "Phase 1 Approved At", key: "approved_at", width: 20 },
    { header: "Phase 2 Submitted At", key: "phase2_submitted_at", width: 20 },
    { header: "Live Review Link", key: "live_review_link", width: 28 },
    { header: "Delivered Screenshot", key: "img_delivered", width: 22 },
    { header: "Review Screenshot", key: "img_review", width: 22 },
    { header: "Seller Feedback Screenshot", key: "img_seller", width: 22 },
    { header: "Phase 2 Approved At", key: "completed_at", width: 20 },
    { header: "Rejected Phase", key: "rejected_phase", width: 15 },
    { header: "Rejection Note", key: "rejection_note", width: 28 },
    { header: "6-Month Archive Date", key: "expires_at", width: 20 },
    { header: "System Order ID", key: "order_id", width: 38 },
  ];

  // Style Header Row
  const headerRow = sheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E293B" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FF334155" } },
      bottom: { style: "medium", color: { argb: "FF0F172A" } },
      left: { style: "thin", color: { argb: "FF334155" } },
      right: { style: "thin", color: { argb: "FF334155" } },
    };
  });

  // 0-indexed column positions of the 4 embedded screenshot columns
  const IMG_COLS = {
    order: 19, // Column T (20th)
    delivered: 23, // Column X (24th)
    review: 24, // Column Y (25th)
    seller: 25, // Column Z (26th)
  };

  const rowsList = (orders ?? []) as any[];

  for (let i = 0; i < rowsList.length; i++) {
    const r = rowsList[i];
    const profile = profileMap.get(r.buyer_id) ?? null;

    const [imgOrder, imgDelivered, imgReview, imgSeller] = await Promise.all([
      fetchImageForExcel(adminSupabase, r.order_id_screenshot_path),
      fetchImageForExcel(adminSupabase, r.delivered_screenshot_path),
      fetchImageForExcel(adminSupabase, r.live_review_screenshot_path),
      fetchImageForExcel(adminSupabase, r.seller_feedback_screenshot_path),
    ]);

    const hasAnyImage = Boolean(
      imgOrder || imgDelivered || imgReview || imgSeller
    );

    const excelRow = sheet.addRow({
      submitted_at: formatIst(r.submitted_at),
      status: getStatusLabel(r),
      paid: r.is_paid ? "Yes" : "No",
      paid_at: formatIst(r.paid_at),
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
      img_order: imgOrder ? "" : "—",
      approved_at: formatIst(r.approved_at),
      phase2_submitted_at: formatIst(r.phase2_submitted_at),
      live_review_link: r.live_review_link ?? "",
      img_delivered: imgDelivered ? "" : "—",
      img_review: imgReview ? "" : "—",
      img_seller: imgSeller ? "" : "—",
      completed_at: formatIst(r.completed_at),
      rejected_phase: r.rejected_phase ? `Phase ${r.rejected_phase}` : "",
      rejection_note: r.rejection_note ?? "",
      expires_at: formatIst(r.expires_at),
      order_id: r.id,
    });

    const rowIndex0 = excelRow.number - 1; // 0-indexed row for image anchor
    excelRow.height = hasAnyImage ? 96 : 24;

    // Zebra fill + clean borders
    const zebraColor = i % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";
    excelRow.eachCell((cell, colNumber) => {
      cell.alignment = {
        vertical: "middle",
        horizontal: colNumber === 17 ? "right" : "left",
        wrapText: true,
      };
      if (colNumber === 17) {
        cell.numFmt = "₹#,##0.00";
      }
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: zebraColor },
      };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });

    // Embed actual images locally inside their cells (no links!)
    const embedImage = (
      img: { base64: string; extension: "jpeg" | "png" } | null,
      col0: number
    ) => {
      if (!img) return;
      const imageId = workbook.addImage({
        base64: `data:image/${img.extension};base64,${img.base64}`,
        extension: img.extension,
      });
      sheet.addImage(imageId, {
        tl: { col: col0 + 0.08, row: rowIndex0 + 0.08 },
        ext: { width: 130, height: 112 },
      });
    };

    embedImage(imgOrder, IMG_COLS.order);
    embedImage(imgDelivered, IMG_COLS.delivered);
    embedImage(imgReview, IMG_COLS.review);
    embedImage(imgSeller, IMG_COLS.seller);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename =
    scope === "expiring"
      ? `fantastic-expiring-backup-${dateStr}.xlsx`
      : `fantastic-full-offline-backup-${dateStr}.xlsx`;

  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
