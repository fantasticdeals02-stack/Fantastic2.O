import { NextResponse } from "next/server";
import {
  deleteFromCloudinary,
  isCloudinaryConfigured,
  uploadToCloudinary,
} from "@/lib/cloudinary";
import { getAuthContext } from "@/lib/supabase/auth";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        { fallback: true, error: "Cloudinary is not configured." },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Image file is required." },
        { status: 400 }
      );
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, and WEBP images are allowed." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Screenshot must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploadRes = await uploadToCloudinary({
      buffer,
      filename: file.name || "screenshot.jpg",
      mimeType: file.type,
      folder: `fantastic-orders/${auth.userId}`,
    });

    if (uploadRes.error || !uploadRes.url) {
      return NextResponse.json(
        { error: uploadRes.error ?? "Upload failed." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, path: uploadRes.url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const url = typeof body?.path === "string" ? body.path.trim() : "";
    if (!url) {
      return NextResponse.json({ ok: true });
    }

    // Buyers can only delete images inside their own folder; staff can delete any
    const isStaff = auth.role === "admin" || auth.role === "employee";
    if (!isStaff && !url.includes(`/fantastic-orders/${auth.userId}/`)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await deleteFromCloudinary(url);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
