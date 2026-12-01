// User images (avatar, book covers): compressed in the browser, uploaded to the public
// Storage bucket `images` under `<uid>/<random>.<ext>`, and referenced by public URL in state.
// If the upload is impossible (offline, signed out, quota) the compressed data URL is stored
// instead so the feature still works. Legacy data URLs keep rendering everywhere.
import { supabase } from "@/integrations/supabase/client";
import { isSafeUrl } from "@/lib/url";
import { getCloudUserId } from "./cloud";

export const IMAGE_BUCKET = "images";

/** True when the value should be rendered as an <img> (data URL or http(s) URL), not as text. */
export function isImageSrc(value: string | undefined | null): value is string {
  if (!value) return false;
  return value.startsWith("data:image/") || isSafeUrl(value);
}

function randomName(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function extFor(type: string): string {
  if (type === "image/webp") return "webp";
  if (type === "image/png") return "png";
  if (type === "image/gif") return "gif";
  return "jpg";
}

/** Upload an already-compressed image; resolves to its public URL, or `fallback` on failure. */
export async function uploadImageBlob(blob: Blob, fallback: string): Promise<string> {
  const uid = getCloudUserId();
  if (!uid) return fallback;
  const type = blob.type || "image/jpeg";
  const path = `${uid}/${randomName()}.${extFor(type)}`;
  try {
    const bucket = supabase.storage.from(IMAGE_BUCKET);
    const { error } = await bucket.upload(path, blob, {
      contentType: type,
      upsert: false,
      cacheControl: "31536000",
    });
    if (error) {
      console.warn("[aegis] image upload failed, keeping it inline", error);
      return fallback;
    }
    return bucket.getPublicUrl(path).data.publicUrl;
  } catch (err) {
    console.warn("[aegis] image upload failed, keeping it inline", err);
    return fallback;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Downscale to fit `maxSize` px; returns a WebP (or JPEG) blob plus a JPEG data URL fallback. */
export async function compressImage(
  file: File,
  maxSize: number,
  quality: number,
): Promise<{ blob: Blob | null; dataUrl: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    let blob = await canvasToBlob(canvas, "image/webp", quality);
    // Browsers without WebP encoding silently return PNG; prefer JPEG then.
    if (!blob || blob.type !== "image/webp")
      blob = await canvasToBlob(canvas, "image/jpeg", quality);
    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Compress + upload a user-picked image; resolves to a public URL or an inline data URL. */
export async function uploadImageFile(file: File, maxSize: number, quality: number) {
  const { blob, dataUrl } = await compressImage(file, maxSize, quality);
  if (!blob) return dataUrl;
  return uploadImageBlob(blob, dataUrl);
}
