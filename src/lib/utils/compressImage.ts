"use client";

/**
 * یک تصویر را در سمت کلاینت فشرده کرده و به صورت Data URL برمی‌گرداند.
 * هدف: رساندن حجم نهایی تصویر به کمتر از ۳۰۰ کیلوبایت.
 */
export async function compressImageToDataUrl(
  file: File,
  maxBytes = 300 * 1024,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("فایل انتخاب‌شده تصویر نیست.");
  }

  const originalDataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(originalDataUrl);

  // حداکثر ابعاد منطقی برای پاسخ آزمون
  const maxDimension = 1800;
  let width = image.naturalWidth || image.width;
  let height = image.naturalHeight || image.height;

  if (!width || !height) {
    throw new Error("تصویر نامعتبر است.");
  }

  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  let quality = 0.85;
  let lastDataUrl = "";

  for (let attempt = 0; attempt < 14; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("پردازش تصویر در این مرورگر پشتیبانی نمی‌شود.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);

    lastDataUrl = canvas.toDataURL("image/jpeg", quality);

    if (approxBytesFromDataUrl(lastDataUrl) <= maxBytes) {
      return lastDataUrl;
    }

    if (quality > 0.4) {
      quality = Math.max(0.35, quality - 0.1);
    } else {
      width = Math.max(400, Math.round(width * 0.85));
      height = Math.max(400, Math.round(height * 0.85));
      quality = 0.7;
    }
  }

  if (approxBytesFromDataUrl(lastDataUrl) > maxBytes) {
    throw new Error(
      "حجم تصویر پس از فشرده‌سازی همچنان زیاد است؛ لطفاً تصویر کوچک‌تری انتخاب کنید.",
    );
  }

  return lastDataUrl;
}

export function approxBytesFromDataUrl(dataUrl: string) {
  const base64 = dataUrl.split(",")[1] ?? "";
  return Math.ceil((base64.length * 3) / 4);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("خطا در خواندن فایل تصویر"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("خطا در بارگذاری تصویر"));
    img.src = src;
  });
}
