import crypto from "crypto";

const CLOUD_NAME = () => process.env.CLOUDINARY_CLOUD_NAME?.trim() || "";
const API_KEY = () => process.env.CLOUDINARY_API_KEY?.trim() || "";
const API_SECRET = () => process.env.CLOUDINARY_API_SECRET?.trim() || "";

export function isCloudinaryConfigured(): boolean {
  return Boolean(CLOUD_NAME() && API_KEY() && API_SECRET());
}

export function isCloudinaryUrl(value: string | null | undefined): boolean {
  return Boolean(
    value &&
      (value.startsWith("https://res.cloudinary.com/") ||
        value.startsWith("http://res.cloudinary.com/"))
  );
}

function sha1Hex(input: string): string {
  return crypto.createHash("sha1").update(input).digest("hex");
}

function signUploadParams(params: Record<string, string>): string {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== "" && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return sha1Hex(`${sorted}${API_SECRET()}`);
}

/**
 * Computes Cloudinary's 8-char URL delivery signature (s--XXXXXXXX--)
 * for private `image/authenticated` resources.
 */
export function signCloudinaryUrl(canonicalUrl: string): string | null {
  if (!isCloudinaryUrl(canonicalUrl) || !API_SECRET()) {
    return null;
  }

  // Strip any existing signature segment if present
  const cleaned = canonicalUrl.replace(/\/s--[^/]+--\//, "/");

  // Format: https://res.cloudinary.com/<cloud>/image/authenticated/<to_sign>
  const marker = "/image/authenticated/";
  const idx = cleaned.indexOf(marker);
  if (idx === -1) {
    // Public Cloudinary URL (type=upload) — already directly readable
    return cleaned;
  }

  const prefix = cleaned.slice(0, idx + marker.length);
  const tail = cleaned.slice(idx + marker.length);

  // Cloudinary delivery signature signs everything AFTER /v<digits>/ if version is present
  const toSign = tail.replace(/^v\d+\//, "");

  const hash = crypto
    .createHash("sha1")
    .update(`${toSign}${API_SECRET()}`)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .slice(0, 8);

  return `${prefix}s--${hash}--/${tail}`;
}

/**
 * Generates a signed JPEG thumbnail URL (400px wide) for offline Excel (.xlsx) embedding,
 * ensuring Excel/Numbers always receive a native JPEG even if Cloudinary stored WebP.
 */
export function signCloudinaryJpegThumbnailUrl(canonicalUrl: string): string | null {
  if (!isCloudinaryUrl(canonicalUrl) || !API_SECRET()) {
    return null;
  }

  const cleaned = canonicalUrl.replace(/\/s--[^/]+--\//, "/");
  const marker = "/image/authenticated/";
  const idx = cleaned.indexOf(marker);
  if (idx === -1) {
    return cleaned.replace("/image/upload/", "/image/upload/c_limit,w_480,f_jpg,q_80/");
  }

  const prefix = cleaned.slice(0, idx + marker.length);
  const tail = cleaned.slice(idx + marker.length);
  const transform = "c_limit,w_480,f_jpg,q_80";
  const withoutVersion = tail.replace(/^v\d+\//, "");
  const toSign = `${transform}/${withoutVersion}`;

  const hash = crypto
    .createHash("sha1")
    .update(`${toSign}${API_SECRET()}`)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .slice(0, 8);

  return `${prefix}s--${hash}--/${transform}/${tail}`;
}

/**
 * Extracts Cloudinary public_id (without version or file extension) from a stored URL.
 */
export function extractCloudinaryPublicId(url: string): string | null {
  if (!isCloudinaryUrl(url)) return null;
  const cleaned = url.replace(/\/s--[^/]+--\//, "/");
  const match = cleaned.match(/\/image\/(?:authenticated|upload)\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z0-9]+)?$/);
  return match ? match[1] : null;
}

/**
 * Uploads an image privately (`type: "authenticated"`) to Cloudinary with
 * efficient incoming compression (max 1600px, auto quality & format).
 * Returns the canonical UNSIGNED private URL to store in Supabase DB.
 */
export async function uploadToCloudinary(params: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  folder: string;
}): Promise<{ url: string | null; error: string | null }> {
  if (!isCloudinaryConfigured()) {
    return { url: null, error: "Cloudinary is not configured on the server." };
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const transformation = "c_limit,w_1600,h_1600,q_auto:good,f_auto";
  const signParams: Record<string, string> = {
    folder: params.folder,
    timestamp,
    transformation,
    type: "authenticated",
  };

  const signature = signUploadParams(signParams);

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], {
    type: params.mimeType || "image/jpeg",
  });
  formData.append("file", blob, params.filename || "screenshot.jpg");
  formData.append("api_key", API_KEY());
  formData.append("timestamp", timestamp);
  formData.append("folder", params.folder);
  formData.append("transformation", transformation);
  formData.append("type", "authenticated");
  formData.append("signature", signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME()}/image/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.secure_url) {
    return {
      url: null,
      error: json?.error?.message || `Cloudinary upload failed (HTTP ${res.status}).`,
    };
  }

  // Strip the temporary s--...-- signature so the stored URL is private/locked
  const canonicalUrl = String(json.secure_url).replace(/\/s--[^/]+--\//, "/");
  return { url: canonicalUrl, error: null };
}

/**
 * Deletes a private Cloudinary image by its stored canonical URL.
 */
export async function deleteFromCloudinary(
  storedUrl: string
): Promise<{ ok: boolean; error: string | null }> {
  if (!isCloudinaryConfigured() || !isCloudinaryUrl(storedUrl)) {
    return { ok: false, error: null };
  }

  const publicId = extractCloudinaryPublicId(storedUrl);
  if (!publicId) {
    return { ok: false, error: "Could not parse Cloudinary public_id." };
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const deliveryType = storedUrl.includes("/image/authenticated/")
    ? "authenticated"
    : "upload";

  const signature = signUploadParams({
    public_id: publicId,
    timestamp,
    type: deliveryType,
  });

  const formData = new FormData();
  formData.append("public_id", publicId);
  formData.append("type", deliveryType);
  formData.append("api_key", API_KEY());
  formData.append("timestamp", timestamp);
  formData.append("signature", signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME()}/image/destroy`,
    {
      method: "POST",
      body: formData,
    }
  );

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: json?.error?.message || `Cloudinary destroy failed (HTTP ${res.status}).`,
    };
  }

  return { ok: true, error: null };
}
