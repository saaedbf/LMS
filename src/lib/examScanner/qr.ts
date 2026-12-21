import jsQR from "jsqr";
import QRCode from "qrcode";
import { parseAnswerSheetToken } from "./barcode";

export type QrMatrix = {
  size: number;
  data: Uint8Array;
};

/**
 * ساخت ماتریس QR برای توکن پاسخ‌برگ. سطح تصحیح خطای M برای توکن‌های
 * شناسایی (حدود ۵۵ کاراکتر) کافی است و اندازه ماژول‌ها را در چاپ A4 بزرگ
 * نگه می‌دارد تا اسکن با دوربین موبایل هم با خطای کم انجام شود.
 */
export function buildAnswerSheetQr(token: string): QrMatrix {
  const qr = QRCode.create(token, { errorCorrectionLevel: "M" });
  return {
    size: qr.modules.size,
    data: Uint8Array.from(qr.modules.data),
  };
}

/**
 * تبدیل ماژول‌های سیاه QR به یک مسیر SVG فشرده (بازه‌های افقی هر ردیف).
 */
export function qrMatrixToSvgPath(matrix: QrMatrix): string {
  const { size, data } = matrix;
  const parts: string[] = [];
  for (let y = 0; y < size; y++) {
    let runStart = -1;
    for (let x = 0; x <= size; x++) {
      const dark = x < size && data[y * size + x] !== 0;
      if (dark && runStart === -1) {
        runStart = x;
      } else if (!dark && runStart !== -1) {
        const width = x - runStart;
        parts.push(`M${runStart} ${y}h${width}v1h-${width}z`);
        runStart = -1;
      }
    }
  }
  return parts.join("");
}

/**
 * خواندن QR پاسخ‌برگ از ImageData. این روش اول اسکنر استفاده می‌شود و
 * در برابر چرخش، پرسپکتیو و نویز بسیار مقاوم‌تر از بارکد خطی قبلی است.
 */
export function decodeAnswerSheetQrFromImageData(
  imageData: ImageData,
): string | null {
  const { width, height, data } = imageData;
  if (width < 40 || height < 40) return null;
  const read = (rgba: Uint8ClampedArray, w: number, h: number) => {
    const result = jsQR(rgba, w, h, {
      inversionAttempts: "attemptBoth",
    });
    if (!result?.data) return null;
    const token = result.data.trim();
    return parseAnswerSheetToken(token) ? token : null;
  };

  // QR در بالای برگه A4 قرار دارد؛ فقط همان بخش (نه کل صفحه) پردازش
  // می‌شود تا سرعت اسکن برگه‌های قدیمی که QR ندارند هم مناسب بماند.
  const cropHeight = Math.min(
    height,
    Math.max(40, Math.round(height * 0.5)),
  );
  const topRgba = data.slice(0, width * cropHeight * 4);
  const direct = read(topRgba, width, cropHeight);
  if (direct) return direct;

  // اگر تصویر کوچک یا کمی تار باشد، نوار بالایی را دو برابر بزرگ‌نمایی
  // می‌کنیم تا ماژول‌های QR برای تشخیص jsQR واضح‌تر شوند.
  if (width > 1200) return null;
  const scale = 2;
  const outWidth = width * scale;
  const outHeight = cropHeight * scale;
  const scaled = new Uint8ClampedArray(outWidth * outHeight * 4);
  for (let y = 0; y < outHeight; y++) {
    const sy = Math.min(cropHeight - 1, Math.floor(y / scale));
    for (let x = 0; x < outWidth; x++) {
      const sx = Math.min(width - 1, Math.floor(x / scale));
      const si = (sy * width + sx) * 4;
      const di = (y * outWidth + x) * 4;
      scaled[di] = topRgba[si];
      scaled[di + 1] = topRgba[si + 1];
      scaled[di + 2] = topRgba[si + 2];
      scaled[di + 3] = 255;
    }
  }
  return read(scaled, outWidth, outHeight);
}
