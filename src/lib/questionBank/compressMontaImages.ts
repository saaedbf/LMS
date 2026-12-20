"use client";

/**
 * تصاویر Base64 داخل فایل HTML مونتا را قبل از ارسال به سرور در مرورگر فشرده می‌کند.
 * نسبت ابعاد تصویر حفظ می‌شود و تنها کیفیت/ابعاد منطقی کاهش می‌یابد تا چیدمان سوال به هم نریزد.
 */

const MAX_IMAGE_DIMENSION = 1600;
const TARGET_IMAGE_BYTES = 450 * 1024;
const MIN_IMAGE_DIMENSION = 700;
const INITIAL_QUALITY = 0.86;
const MIN_QUALITY = 0.6;

const IMG_DATA_URL_RE =
  /(<img\b[^>]*?\bsrc\s*=\s*)(["'])(data:image\/(?:png|jpe?g|webp);base64,[^"']+)\2/gi;

export type CompressMontaHtmlResult = {
  html: string;
  compressedImages: number;
  originalBytes: number;
  compressedBytes: number;
};

function utf8Bytes(value: string) {
  return new TextEncoder().encode(value).length;
}

function base64Bytes(dataUrl: string) {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("خطا در بارگذاری تصویر"));
    img.src = src;
  });
}

async function compressDataUrl(dataUrl: string): Promise<string | null> {
  const originalBytes = base64Bytes(dataUrl);
  if (originalBytes < 40 * 1024) return null;

  const img = await loadImage(dataUrl);
  const sourceWidth = img.naturalWidth || img.width;
  const sourceHeight = img.naturalHeight || img.height;
  if (!sourceWidth || !sourceHeight) return null;

  const isJpeg = /^data:image\/jpe?g/i.test(dataUrl);
  const maxSourceSide = Math.max(sourceWidth, sourceHeight);
  const initialScale = Math.min(1, MAX_IMAGE_DIMENSION / maxSourceSide);
  let width = Math.max(1, Math.round(sourceWidth * initialScale));
  let height = Math.max(1, Math.round(sourceHeight * initialScale));
  let quality = INITIAL_QUALITY;
  let lastCandidate = "";

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    if (isJpeg) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);

    let candidate = canvas.toDataURL(
      isJpeg ? "image/jpeg" : "image/webp",
      quality,
    );
    // اگر مرورگر WebP را پشتیبانی نکند، برای تصاویر دارای شفافیت PNG نگه می‌داریم.
    if (!isJpeg && !candidate.startsWith("data:image/webp")) {
      candidate = canvas.toDataURL("image/png");
    }
    lastCandidate = candidate;

    if (base64Bytes(candidate) <= TARGET_IMAGE_BYTES) {
      return candidate.length < dataUrl.length ? candidate : null;
    }

    if (quality > MIN_QUALITY) {
      quality = Math.max(MIN_QUALITY, quality - 0.08);
    } else if (Math.max(width, height) > MIN_IMAGE_DIMENSION) {
      width = Math.max(1, Math.round(width * 0.82));
      height = Math.max(1, Math.round(height * 0.82));
      quality = 0.75;
    } else {
      break;
    }
  }

  return lastCandidate && lastCandidate.length < dataUrl.length
    ? lastCandidate
    : null;
}

export async function compressMontaHtmlImages(
  html: string,
  options?: { onProgress?: (done: number, total: number) => void },
): Promise<CompressMontaHtmlResult> {
  const originalBytes = utf8Bytes(html);
  const matches = Array.from(html.matchAll(IMG_DATA_URL_RE));
  if (matches.length === 0) {
    return {
      html,
      compressedImages: 0,
      originalBytes,
      compressedBytes: originalBytes,
    };
  }

  const uniqueDataUrls = Array.from(new Set(matches.map((m) => m[3])));
  const compressedByUrl = new Map<string, string>();
  let done = 0;

  for (const dataUrl of uniqueDataUrls) {
    try {
      const compressed = await compressDataUrl(dataUrl);
      if (compressed) compressedByUrl.set(dataUrl, compressed);
    } catch {
      // در صورت خطا همان تصویر اصلی حفظ می‌شود تا پردازش متوقف نشود.
    }
    done += 1;
    options?.onProgress?.(done, uniqueDataUrls.length);
  }

  if (compressedByUrl.size === 0) {
    return {
      html,
      compressedImages: 0,
      originalBytes,
      compressedBytes: originalBytes,
    };
  }

  let output = "";
  let lastIndex = 0;
  let replaced = 0;

  for (const match of matches) {
    const index = match.index ?? 0;
    const prefix = match[1];
    const quote = match[2];
    const dataUrl = match[3];
    const compressed = compressedByUrl.get(dataUrl);
    if (!compressed) continue;

    output += html.slice(lastIndex, index);
    output += `${prefix}${quote}${compressed}${quote}`;
    lastIndex = index + match[0].length;
    replaced += 1;
  }
  output += html.slice(lastIndex);

  return {
    html: output,
    compressedImages: replaced,
    originalBytes,
    compressedBytes: utf8Bytes(output),
  };
}
