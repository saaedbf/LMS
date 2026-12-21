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
const TOKEN_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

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
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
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
    !TOKEN_ID_RE.test(examId) ||
    !TOKEN_ID_RE.test(enrollmentId) ||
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

type RowBarcodeInfo = {
  offset: number;
  start: number;
  end: number;
  min: number;
  max: number;
};

/**
 * پیدا کردن خوشه اصلی بارکد در یک ردیف افقی از تصویر خاکستری.
 * خوشه‌های عریض‌تر از ۲۵٪ عرض تصویر و دارای حداقل ۶۰ بازه سیاه بررسی می‌شوند
 * تا نشانه‌های گوشه یا متن‌های اطراف با بارکد اشتباه گرفته نشوند.
 */
function findRowBarcodeCluster(
  gray: Uint8ClampedArray,
  width: number,
  y: number,
): RowBarcodeInfo | null {
  const offset = y * width;
  let min = 255;
  let max = 0;
  for (let x = 0; x < width; x++) {
    const v = gray[offset + x];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (max - min < 45) return null;
  const threshold = (min + max) / 2;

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

  for (const cluster of clusters) {
    const span = cluster.end - cluster.start + 1;
    if (span < width * 0.25) continue;
    if (cluster.runs < 60 || cluster.runs * 2 < 80) continue;
    return {
      offset,
      start: cluster.start,
      end: cluster.end,
      min,
      max,
    };
  }
  return null;
}

/**
 * نمونه‌برداری از ۶۰۰ ماژول بارکد با میانگین‌گیری سطحی روی پیکسل‌های هر ماژول.
 * خروجی مقدار تیرگی نرمال‌شده بین ۰ (سفید) و ۱ (سیاه) برای هر ماژول است.
 */
function sampleRowProfileInto(
  out: Float32Array,
  gray: Uint8ClampedArray,
  width: number,
  info: RowBarcodeInfo,
  startAdjustPx: number,
  endAdjustPx: number,
) {
  const start = info.start + startAdjustPx;
  const endExclusive = info.end + 1 + endAdjustPx;
  const span = endExclusive - start;
  const denom = Math.max(1, info.max - info.min);
  const { offset } = info;

  if (span <= 0) {
    out.fill(0);
    return;
  }

  for (let i = 0; i < BARCODE_TOTAL_MODULES; i++) {
    const x0 = start + (i * span) / BARCODE_TOTAL_MODULES;
    const x1 = start + ((i + 1) * span) / BARCODE_TOTAL_MODULES;
    const firstPixel = Math.floor(x0);
    let lastPixel = Math.ceil(x1);
    if (lastPixel <= firstPixel) lastPixel = firstPixel + 1;

    let sumGray = 0;
    let weight = 0;
    for (let px = firstPixel; px < lastPixel; px++) {
      if (px < 0 || px >= width) continue;
      const overlap = Math.min(x1, px + 1) - Math.max(x0, px);
      if (overlap <= 0) continue;
      sumGray += gray[offset + px] * overlap;
      weight += overlap;
    }

    let grayValue: number;
    if (weight > 0) {
      grayValue = sumGray / weight;
    } else {
      const nearest = Math.min(
        width - 1,
        Math.max(0, Math.floor((x0 + x1) / 2)),
      );
      grayValue = gray[offset + nearest];
    }

    let darkness = (info.max - grayValue) / denom;
    if (darkness < 0) darkness = 0;
    else if (darkness > 1) darkness = 1;
    out[i] = darkness;
  }
}

function decodeBarcodeFromInfo(
  gray: Uint8ClampedArray,
  width: number,
  info: RowBarcodeInfo,
): string | null {
  const profile = new Float32Array(BARCODE_TOTAL_MODULES);
  sampleRowProfileInto(profile, gray, width, info, 0, 0);
  const bits: number[] = new Array(BARCODE_TOTAL_MODULES);
  for (let i = 0; i < BARCODE_TOTAL_MODULES; i++) {
    bits[i] = profile[i] >= 0.5 ? 1 : 0;
  }
  const decoded = decodeBarcodeBits(bits);
  if (!decoded) return null;
  return parseAnswerSheetToken(decoded) ? decoded : null;
}

function toGray(imageData: ImageData) {
  const { width, height, data } = imageData;
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = Math.round(
      data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114,
    );
  }
  return gray;
}

type PreparedCandidate = {
  token: string;
  bits: Uint8Array;
  enrollmentStartBit: number;
  enrollmentBitCount: number;
  candidateEndBit: number;
};

function prepareCandidate(token: string): PreparedCandidate | null {
  const parsed = parseAnswerSheetToken(token);
  if (!parsed) return null;
  try {
    const payloadBytes = new TextEncoder().encode(token).length;
    const bits = encodeBarcodeBits(token);
    if (bits.length !== BARCODE_TOTAL_MODULES) return null;
    const examIdBytes = new TextEncoder().encode(parsed.examId).length;
    const enrollmentBytes = new TextEncoder().encode(
      parsed.enrollmentId,
    ).length;
    return {
      token,
      bits: Uint8Array.from(bits),
      enrollmentStartBit: 24 + (examIdBytes + 1) * 8,
      enrollmentBitCount: enrollmentBytes * 8,
      candidateEndBit: Math.min(
        PAYLOAD_END_MODULE,
        24 + payloadBytes * 8,
      ),
    };
  } catch {
    return null;
  }
}

function moduleError(darkness: number, expectedBit: number) {
  return expectedBit === 1 ? 1 - darkness : darkness;
}

/**
 * تلاش برای خواندن بارکد با استفاده از فهرست توکن‌های مورد انتظار (دانش‌آموزان
 * و صفحات همان آزمون). این روش در برابر خطای چند بیت، لرزش چاپ و کمی انحراف
 * مقیاس مقاوم است و می‌تواند بارکدهای چاپ‌شده قبلی را هم بازیابی کند.
 */
function decodeBarcodeByCandidates(
  gray: Uint8ClampedArray,
  width: number,
  rows: RowBarcodeInfo[],
  candidateTokens: string[],
): string | null {
  const prepared: PreparedCandidate[] = [];
  for (const token of candidateTokens) {
    const item = prepareCandidate(token);
    if (item) prepared.push(item);
  }
  if (prepared.length === 0 || rows.length === 0) return null;

  // حداکثر ۳۲ ردیف با فاصله تقریباً یکنواخت از ناحیه بارکد برای میانگین‌گیری.
  const maxRows = 32;
  const sampledRows =
    rows.length <= maxRows
      ? rows
      : rows.filter(
          (_, index) =>
            index % Math.ceil(rows.length / maxRows) === 0,
        ).slice(0, maxRows);
  if (sampledRows.length === 0) return null;

  // بخش مقایسه‌شده بین همه کاندیدها: examId برای بررسی تعلق به آزمون جاری
  // و بخش اختصاصی هر کاندید (enrollmentId و صفحه) برای تشخیص دانش‌آموز.
  const baseBits = prepared[0].bits;
  const baseParsed = parseAnswerSheetToken(prepared[0].token);
  const examIdBits = baseParsed
    ? new TextEncoder().encode(baseParsed.examId).length * 8
    : 0;
  const validationIndices: number[] = [];
  for (let i = 0; i < examIdBits; i++) {
    validationIndices.push(24 + i);
  }
  const bestScores = new Float64Array(prepared.length);
  const bestCandidateScores = new Float64Array(prepared.length);
  const bestValidationScores = new Float64Array(prepared.length);
  const bestEnrollmentCorr = new Float64Array(prepared.length);
  const bestEnrollmentError = new Float64Array(prepared.length);
  bestScores.fill(Infinity);
  bestCandidateScores.fill(Infinity);
  bestValidationScores.fill(-1);
  bestEnrollmentCorr.fill(-1);
  bestEnrollmentError.fill(1);

  // اختلاف لبه‌های تشخیص داده‌شده با لبه واقعی معمولاً در حد یکی دو پیکسل است.
  // ترکیب جابه‌جایی لبه چپ و راست را جستجو می‌کنیم تا نمونه‌برداری روی مرکز
  // ماژول‌ها بنشیند.
  const adjustments = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
  const aggregate = new Float32Array(BARCODE_TOTAL_MODULES);
  const rowProfile = new Float32Array(BARCODE_TOTAL_MODULES);

  for (const leftAdjust of adjustments) {
    for (const rightAdjust of adjustments) {
      aggregate.fill(0);
      for (const row of sampledRows) {
        sampleRowProfileInto(
          rowProfile,
          gray,
          width,
          row,
          leftAdjust,
          rightAdjust,
        );
        for (let i = 0; i < BARCODE_TOTAL_MODULES; i++) {
          aggregate[i] += rowProfile[i];
        }
      }
      for (let i = 0; i < BARCODE_TOTAL_MODULES; i++) {
        aggregate[i] /= sampledRows.length;
      }

      let validationError = 0;
      for (const idx of validationIndices) {
        validationError += moduleError(aggregate[idx], baseBits[idx]);
      }
      validationError /= Math.max(1, validationIndices.length);

      for (let c = 0; c < prepared.length; c++) {
        const candidate = prepared[c];
        const bits = candidate.bits;
        // امتیاز هر کاندید روی تمام ۶۰۰ ماژول (شامل الگوهای ثابت و داده)
        // محاسبه می‌شود تا هم‌ترازی لبه‌ها با کل الگو سنجیده شود؛ امتیازدهی
        // فقط روی بیت‌های متغیر بین کاندیدها به دلیل تعداد کم آن بیت‌ها
        // می‌تواند هم‌ترازی را اشتباه انتخاب کند.
        let error = 0;
        for (let i = 0; i < BARCODE_TOTAL_MODULES; i++) {
          error += moduleError(aggregate[i], bits[i]);
        }
        error /= BARCODE_TOTAL_MODULES;
        if (error < bestScores[c]) {
          bestScores[c] = error;
          bestValidationScores[c] = 1 - validationError;

          let ex = 0;
          let ey = 0;
          let exx = 0;
          let eyy = 0;
          let exy = 0;
          let enrollmentError = 0;
          let candidateError = 0;
          let candidateCount = 0;
          const start = candidate.enrollmentStartBit;
          const count = Math.max(1, candidate.enrollmentBitCount);
          for (let k = 0; k < count; k++) {
            const idx = start + k;
            if (idx >= BARCODE_TOTAL_MODULES) break;
            const x = aggregate[idx];
            const y = bits[idx];
            ex += x;
            ey += y;
            exx += x * x;
            eyy += y * y;
            exy += x * y;
            enrollmentError += moduleError(x, y);
          }
          // بخش اختصاصی هر کاندید (enrollmentId و شماره صفحه) مبنای
          // رتبه‌بندی بین دانش‌آموزان/صفحات است؛ بخش‌های مشترک examId،
          // الگوهای ثابت و فضای خالی انتهایی فقط برای هم‌ترازی و
          // اعتبارسنجی استفاده می‌شوند.
          for (let idx = start; idx < candidate.candidateEndBit; idx++) {
            candidateError += moduleError(aggregate[idx], bits[idx]);
            candidateCount++;
          }
          const eNum = count * exy - ex * ey;
          const eDen = Math.sqrt(
            Math.max(0, count * exx - ex * ex) *
              Math.max(0, count * eyy - ey * ey),
          );
          bestEnrollmentCorr[c] = eDen > 1e-9 ? eNum / eDen : 0;
          bestEnrollmentError[c] = enrollmentError / count;
          bestCandidateScores[c] =
            candidateCount > 0 ? candidateError / candidateCount : 1;
        }
      }
    }
  }

  // رتبه‌بندی کاندیدها بر اساس بخش اختصاصی هر کاندید
  const order = prepared
    .map((_, index) => index)
    .sort((a, b) => bestCandidateScores[a] - bestCandidateScores[b]);
  const bestIndex = order[0];
  const bestToken = prepared[bestIndex].token;
  const bestScore = bestScores[bestIndex];
  const bestCandidateScore = bestCandidateScores[bestIndex];
  const bestValidationScore = bestValidationScores[bestIndex];
  const bestEnrollCorr = bestEnrollmentCorr[bestIndex];
  const bestEnrollError = bestEnrollmentError[bestIndex];
  if (!Number.isFinite(bestScore)) return null;

  // بارکد باید به اندازه کافی با الگوی همین آزمون هم‌خوانی داشته باشد.
  // بخش examId بررسی می‌کند برگه متعلق به آزمون جاری باشد و بخش
  // enrollmentId/صفحه مانع ثبت اشتباه دانش‌آموز دیگر می‌شود.
  if (bestScore > 0.43) return null;
  if (bestValidationScore < 0.55) return null;
  if (bestEnrollCorr < 0.4) return null;
  if (bestEnrollError > 0.385) return null;
  if (bestCandidateScore > 0.36) return null;

  const bestParsed = parseAnswerSheetToken(bestToken);
  if (!bestParsed) return null;

  // فاصله از کاندیدی با دانش‌آموز دیگر باید معنادار باشد؛ اختلاف صفحات یک
  // دانش‌آموز فقط چند بیت است و نباید باعث رد شدن شود.
  const bestStudentKey = bestParsed.enrollmentId;
  for (const index of order.slice(1)) {
    const parsed = parseAnswerSheetToken(prepared[index].token);
    if (!parsed || parsed.enrollmentId === bestStudentKey) continue;
    const margin = bestCandidateScores[index] - bestCandidateScore;
    if (margin < 0.012) return null;
    break;
  }

  return bestToken;
}

/**
 * تلاش برای خواندن بارکد از ImageData (مرورگر).
 * در صورت ارائه candidateTokens، ابتدا تلاش دقیق و سپس تطبیق مقاوم با
 * کاندیدهای همان آزمون انجام می‌شود.
 */
export function decodeBarcodeFromImageData(
  imageData: ImageData,
  candidateTokens?: string[],
): string | null {
  const { width, height } = imageData;
  const gray = toGray(imageData);

  const candidateSet = candidateTokens?.length
    ? new Set(candidateTokens)
    : null;

  // بارکد در بخش بالایی برگه قرار دارد؛ برای اطمینان کل بخش بالایی بررسی می‌شود.
  const maxY = Math.min(height, Math.floor(height * 0.55));
  const step = Math.max(1, Math.floor(maxY / 800));
  const rowInfos: RowBarcodeInfo[] = [];
  let exactToken: string | null = null;

  for (let y = 2; y < maxY; y += step) {
    const info = findRowBarcodeCluster(gray, width, y);
    if (!info) continue;

    if (!exactToken) {
      const decoded = decodeBarcodeFromInfo(gray, width, info);
      if (decoded) {
        if (!candidateSet) return decoded;
        if (candidateSet.has(decoded)) return decoded;
        // اگر توکن سالم به نظر می‌رسد اما در فهرست کاندیدهای همین آزمون
        // نیست، ابتدا تطبیق مقاوم انجام می‌شود تا خطای چند بیتی باعث
        // تشخیص اشتباه آزمون/دانش‌آموز نشود.
        exactToken = decoded;
      }
    }

    // فقط ردیف‌های متعلق به باند بارکد (عرض کافی) برای تطبیق نرم ذخیره می‌شوند.
    if (rowInfos.length < 160) rowInfos.push(info);
  }

  if (candidateTokens?.length && rowInfos.length > 0) {
    const matched = decodeBarcodeByCandidates(
      gray,
      width,
      rowInfos,
      candidateTokens,
    );
    if (matched) return matched;
  }

  return exactToken;
}
