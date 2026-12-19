/**
 * بارکد اختصاصی برگه پاسخ (سبک بارکد خطی) با طول ثابت ۶۰۰ ماژول.
 *
 * ساختار ۶۰۰ بیت:
 *  - ۱۶ بیت آغازین: 1010101010101010
 *  - ۸ بیت طول payload (بایت)
 *  - حداکثر ۵۶۸ بیت payload (۷۱ بایت UTF-8)
 *  - ۸ بیت پایانی: 10101011
 *
 * چون هم چاپ و هم اسکن در اختیار خودمان است، این قالب ساده و مقاوم
 * به تغییر مقیاس/انحراف کوچک است و نیازی به کتابخانه خارجی ندارد.
 */

export const BARCODE_TOTAL_MODULES = 600;
export const BARCODE_START_GUARD = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0];
export const BARCODE_END_GUARD = [1, 0, 1, 0, 1, 0, 1, 1];
const MAX_PAYLOAD_BYTES = 71;
const PAYLOAD_END_MODULE = BARCODE_TOTAL_MODULES - BARCODE_END_GUARD.length; // 592

export function encodeBarcodeBits(payload: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(payload));
  if (bytes.length > MAX_PAYLOAD_BYTES) {
    throw new Error("بارکد بیش از حد طولانی است");
  }

  const bits: number[] = [];
  bits.push(...BARCODE_START_GUARD);

  for (let i = 7; i >= 0; i--) {
    bits.push((bytes.length >> i) & 1);
  }
  for (const byte of bytes) {
    for (let i = 7; i >= 0; i--) {
      bits.push((byte >> i) & 1);
    }
  }

  // فضای خالی بین داده و نگهبان پایانی با الگوی یک‌درمیان پر می‌شود تا
  // بارکد در تمام طول ۶۰۰ ماژول یک ناحیه پیوسته داشته باشد و اسکنر بتواند
  // ابتدا و انتهای واقعی بارکد را پیدا کند.
  let fillIndex = bits.length;
  while (bits.length < PAYLOAD_END_MODULE) {
    bits.push(fillIndex % 2 === 0 ? 1 : 0);
    fillIndex++;
  }
  bits.push(...BARCODE_END_GUARD);

  return bits;
}

export function decodeBarcodeBits(bits: number[]): string | null {
  if (bits.length !== BARCODE_TOTAL_MODULES) return null;
  for (let i = 0; i < BARCODE_START_GUARD.length; i++) {
    if (bits[i] !== BARCODE_START_GUARD[i]) return null;
  }
  const endStart = PAYLOAD_END_MODULE;
  for (let i = 0; i < BARCODE_END_GUARD.length; i++) {
    if (bits[endStart + i] !== BARCODE_END_GUARD[i]) return null;
  }

  let len = 0;
  for (let i = 0; i < 8; i++) {
    len = (len << 1) | bits[16 + i];
  }
  if (len <= 0 || len > MAX_PAYLOAD_BYTES) return null;

  const bytes = new Uint8Array(len);
  let bitIndex = 24;
  for (let i = 0; i < len; i++) {
    let value = 0;
    for (let j = 0; j < 8; j++) {
      value = (value << 1) | bits[bitIndex++];
    }
    bytes[i] = value;
  }

  try {
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/** تبدیل بیت‌ها به بازه‌های سیاه برای رسم SVG */
export function barcodeRuns(bits: number[]): { start: number; width: number }[] {
  const runs: { start: number; width: number }[] = [];
  let start = -1;
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === 1 && start === -1) start = i;
    if (bits[i] === 0 && start !== -1) {
      runs.push({ start, width: i - start });
      start = -1;
    }
  }
  if (start !== -1) runs.push({ start, width: bits.length - start });
  return runs;
}

export function buildAnswerSheetToken(input: {
  examId: string;
  enrollmentId: string;
  page: number; // 1-based
  pageCount: number;
}) {
  return `${input.examId}|${input.enrollmentId}|${input.page}|${input.pageCount}`;
}

export function parseAnswerSheetToken(token: string): {
  examId: string;
  enrollmentId: string;
  page: number;
  pageCount: number;
} | null {
  const parts = token.split("|");
  if (parts.length !== 4) return null;
  const [examId, enrollmentId, pageStr, pageCountStr] = parts;
  const page = Number(pageStr);
  const pageCount = Number(pageCountStr);
  if (
    !examId ||
    !enrollmentId ||
    !Number.isInteger(page) ||
    !Number.isInteger(pageCount) ||
    page < 1 ||
    pageCount < 1 ||
    page > pageCount
  ) {
    return null;
  }
  return { examId, enrollmentId, page, pageCount };
}

/**
 * تلاش برای خواندن بارکد از یک ردیف افقی از تصویر خاکستری.
 */
function decodeBarcodeFromRow(
  gray: Uint8ClampedArray,
  width: number,
  y: number,
): string | null {
  const offset = y * width;
  let min = 255;
  let max = 0;
  for (let x = 0; x < width; x++) {
    const v = gray[offset + x];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (max - min < 55) return null;
  const threshold = (min + max) / 2;

  // ابتدا بازه‌های سیاه ردیف را پیدا می‌کنیم و خوشه‌ی اصلی بارکد را از
  // نشانه‌های گوشه و متن‌های اطراف جدا می‌کنیم.
  const runs: { start: number; end: number }[] = [];
  let runStart = -1;
  for (let x = 0; x < width; x++) {
    const dark = gray[offset + x] < threshold;
    if (dark && runStart === -1) runStart = x;
    if (!dark && runStart !== -1) {
      runs.push({ start: runStart, end: x - 1 });
      runStart = -1;
    }
  }
  if (runStart !== -1) runs.push({ start: runStart, end: width - 1 });
  if (runs.length < 20) return null;

  const maxGap = Math.max(2, width * 0.022);
  const clusters: { start: number; end: number; runs: number }[] = [];
  let clusterStart = runs[0].start;
  let clusterEnd = runs[0].end;
  let clusterRuns = 1;
  for (let i = 1; i < runs.length; i++) {
    if (runs[i].start - clusterEnd - 1 <= maxGap) {
      clusterEnd = runs[i].end;
      clusterRuns++;
    } else {
      clusters.push({
        start: clusterStart,
        end: clusterEnd,
        runs: clusterRuns,
      });
      clusterStart = runs[i].start;
      clusterEnd = runs[i].end;
      clusterRuns = 1;
    }
  }
  clusters.push({ start: clusterStart, end: clusterEnd, runs: clusterRuns });

  clusters.sort(
    (a, b) => b.end - b.start - (a.end - a.start) || b.runs - a.runs,
  );
  const barcodeCluster = clusters[0];
  const first = barcodeCluster.start;
  const last = barcodeCluster.end;
  if (last - first < width * 0.25) return null;
  if (barcodeCluster.runs < 60) return null;

  const transitions = barcodeCluster.runs * 2;
  if (transitions < 80) return null;

  const span = last - first + 1;
  const bits: number[] = new Array(BARCODE_TOTAL_MODULES);
  for (let i = 0; i < BARCODE_TOTAL_MODULES; i++) {
    const cx = first + ((i + 0.5) * span) / BARCODE_TOTAL_MODULES;
    const x = Math.min(width - 1, Math.max(0, Math.floor(cx)));
    bits[i] = gray[offset + x] < threshold ? 1 : 0;
  }

  return decodeBarcodeBits(bits);
}

/**
 * تلاش برای خواندن بارکد از ImageData (مرورگر).
 */
export function decodeBarcodeFromImageData(imageData: ImageData): string | null {
  const { width, height, data } = imageData;
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    // ترکیب روشنایی
    gray[p] = Math.round(
      data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114,
    );
  }

  // بارکد در بخش بالایی برگه قرار دارد؛ برای اطمینان کل تصویر بررسی می‌شود.
  const maxY = Math.min(height, Math.floor(height * 0.55));
  const step = Math.max(1, Math.floor(maxY / 700));
  for (let y = 2; y < maxY; y += step) {
    const decoded = decodeBarcodeFromRow(gray, width, y);
    if (decoded) return decoded;
  }
  return null;
}
