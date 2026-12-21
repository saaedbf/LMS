import {
  buildAnswerSheetToken,
  decodeBarcodeFromImageData,
  parseAnswerSheetToken,
} from "./barcode";
import { decodeAnswerSheetQrFromImageData } from "./qr";
import {
  ANSWER_SHEET_FIDUCIALS,
  buildAnswerSheetLayout,
  getAnswerSheetPageCount,
} from "./layout";

export type Point = { x: number; y: number };

export type DetectedSheetCorners = {
  TL: Point;
  TR: Point;
  BL: Point;
  BR: Point;
  pxPerMm: number;
};

function toGrayscale(imageData: ImageData) {
  const { width, height, data } = imageData;
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = Math.round(
      data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114,
    );
  }
  return gray;
}

function otsuThreshold(gray: Uint8ClampedArray) {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let maxVariance = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * پیدا کردن چهار نشانه مربعی گوشه برگه پاسخ‌برگ.
 */
export function detectSheetCorners(
  imageData: ImageData,
): DetectedSheetCorners | null {
  const { width, height } = imageData;
  if (width < 200 || height < 200) return null;
  const gray = toGrayscale(imageData);
  const threshold = Math.min(170, otsuThreshold(gray));
  const totalPixels = width * height;

  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  // نشانه گوشه ممکن است در چاپ/اسکن به دلیل فشرده‌شدن عمودی یا افقی
  // مستطیلی با نسبت ابعاد بیش از ۱ باشد؛ پس تشخیص را به مربع محدود نمی‌کنیم.
  const minSide = Math.max(4, width * 0.006);
  const maxSide = width * 0.18;
  const candidates: {
    cx: number;
    cy: number;
    area: number;
    side: number;
  }[] = [];

  const isDark = (idx: number) => gray[idx] <= threshold;

  for (let sy = 0; sy < height; sy += 1) {
    for (let sx = 0; sx < width; sx += 1) {
      const startIdx = sy * width + sx;
      if (visited[startIdx] || !isDark(startIdx)) continue;

      let top = 0;
      stack[top++] = startIdx;
      visited[startIdx] = 1;
      let area = 0;
      let sumX = 0;
      let sumY = 0;
      let minX = sx;
      let maxX = sx;
      let minY = sy;
      let maxY = sy;

      while (top > 0) {
        const idx = stack[--top];
        const x = idx % width;
        const y = (idx / width) | 0;
        area++;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const neighbors = [
          idx - 1,
          idx + 1,
          idx - width,
          idx + width,
        ];
        for (let k = 0; k < 4; k++) {
          const n = neighbors[k];
          if (n < 0 || n >= totalPixels || visited[n]) continue;
          if (Math.abs((n % width) - x) > 1) continue;
          if (!isDark(n)) continue;
          visited[n] = 1;
          stack[top++] = n;
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < minSide || bh < minSide) continue;
      if (bw > maxSide || bh > maxSide) continue;
      const aspect = bw / bh;
      if (aspect < 0.12 || aspect > 7) continue;
      const fillRatio = area / (bw * bh);
      if (fillRatio < 0.55) continue;
      if (area < totalPixels * 0.00008) continue;
      candidates.push({
        cx: sumX / area,
        cy: sumY / area,
        area,
        side: (bw + bh) / 2,
      });
    }
  }

  if (candidates.length < 4) return null;

  // در صورت وجود کاندیدهای اضافی، بزرگ‌ترین‌ها را نگه می‌داریم.
  const topCandidates = candidates
    .sort((a, b) => b.area - a.area)
    .slice(0, 80);

  const pick = (score: (c: (typeof topCandidates)[number]) => number) => {
    let best = topCandidates[0];
    let bestScore = Infinity;
    for (const c of topCandidates) {
      const s = score(c);
      if (s < bestScore) {
        bestScore = s;
        best = c;
      }
    }
    return best;
  };

  const TL = pick((c) => c.cx + c.cy);
  const TR = pick((c) => width - c.cx + c.cy);
  const BL = pick((c) => c.cx + height - c.cy);
  const BR = pick((c) => width - c.cx + height - c.cy);

  const unique = new Set([TL, TR, BL, BR]);
  if (unique.size < 4) return null;

  const sheetWidthMm =
    ANSWER_SHEET_FIDUCIALS[1].cx - ANSWER_SHEET_FIDUCIALS[0].cx; // 186
  const topWidth = Math.hypot(TR.cx - TL.cx, TR.cy - TL.cy);
  const bottomWidth = Math.hypot(BR.cx - BL.cx, BR.cy - BL.cy);
  const pxPerMm = (topWidth + bottomWidth) / 2 / sheetWidthMm;

  return {
    TL: { x: TL.cx, y: TL.cy },
    TR: { x: TR.cx, y: TR.cy },
    BL: { x: BL.cx, y: BL.cy },
    BR: { x: BR.cx, y: BR.cy },
    pxPerMm,
  };
}

const SHEET_TL = ANSWER_SHEET_FIDUCIALS[0];
const SHEET_TR = ANSWER_SHEET_FIDUCIALS[1];
const SHEET_BL = ANSWER_SHEET_FIDUCIALS[2];
const SHEET_BR = ANSWER_SHEET_FIDUCIALS[3];

function mapSheetPointToImage(
  x: number,
  y: number,
  corners: DetectedSheetCorners,
): Point {
  const u = (x - SHEET_TL.cx) / (SHEET_TR.cx - SHEET_TL.cx);
  const v = (y - SHEET_TL.cy) / (SHEET_BL.cy - SHEET_TL.cy);
  const topX = corners.TL.x + u * (corners.TR.x - corners.TL.x);
  const topY = corners.TL.y + u * (corners.TR.y - corners.TL.y);
  const bottomX = corners.BL.x + u * (corners.BR.x - corners.BL.x);
  const bottomY = corners.BL.y + u * (corners.BR.y - corners.BL.y);
  return {
    x: topX + v * (bottomX - topX),
    y: topY + v * (bottomY - topY),
  };
}

function sampleDarkness(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  px: number,
  py: number,
  radiusPx: number,
) {
  let sum = 0;
  let count = 0;
  const radius = Math.max(1, Math.round(radiusPx));
  const cx = Math.round(px);
  const cy = Math.round(py);
  const r2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy++) {
    const y = cy + dy;
    if (y < 0 || y >= height) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const x = cx + dx;
      if (x < 0 || x >= width) continue;
      const v = gray[y * width + x];
      sum += 1 - v / 255;
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

function sampleGrayBilinear(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
) {
  const cx = Math.max(0, Math.min(width - 1, x));
  const cy = Math.max(0, Math.min(height - 1, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;
  const top = gray[y0 * width + x0] * (1 - fx) + gray[y0 * width + x1] * fx;
  const bottom = gray[y1 * width + x0] * (1 - fx) + gray[y1 * width + x1] * fx;
  return top * (1 - fy) + bottom * fy;
}

function ringDarkness(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  samples = 12,
) {
  let sum = 0;
  for (let i = 0; i < samples; i += 1) {
    const angle = (i / samples) * Math.PI * 2;
    const v = sampleGrayBilinear(
      gray,
      width,
      height,
      cx + Math.cos(angle) * radius,
      cy + Math.sin(angle) * radius,
    );
    sum += 1 - v / 255;
  }
  return sum / samples;
}

/**
 * حلقه چاپی هر حباب را در اطراف مکان تقریبی آن پیدا می‌کند تا خطای
 * چاپ/اسکن (جابه‌جایی یا تغییر مقیاس جزئی) باعث جابه‌جا افتادن نمونه‌گیری
 * یا خالی تشخیص داده شدن گزینه پر شده نشود.
 */
function refineBubbleCenter(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  expectedX: number,
  expectedY: number,
  radiusPx: number,
  pxPerMm: number,
) {
  const maxOffset = Math.max(3, pxPerMm * 4);
  const coarseStep = Math.max(1, Math.round(pxPerMm * 0.45));
  const innerDelta = Math.max(0.8, radiusPx * 0.07);

  const evaluate = (x: number, y: number) => {
    const band =
      (ringDarkness(gray, width, height, x, y, Math.max(1, radiusPx - innerDelta)) +
        ringDarkness(gray, width, height, x, y, radiusPx) +
        ringDarkness(gray, width, height, x, y, radiusPx + innerDelta)) /
      3;
    const outer = ringDarkness(
      gray,
      width,
      height,
      x,
      y,
      radiusPx * 1.55,
      8,
    );
    return band - outer * 0.25;
  };

  let bestX = expectedX;
  let bestY = expectedY;
  let bestScore = -Infinity;

  const coarseLimit = Math.round(maxOffset);
  const coarseLimitSq = maxOffset * maxOffset;
  for (let dy = -coarseLimit; dy <= coarseLimit; dy += coarseStep) {
    for (let dx = -coarseLimit; dx <= coarseLimit; dx += coarseStep) {
      if (dx * dx + dy * dy > coarseLimitSq) continue;
      const score = evaluate(expectedX + dx, expectedY + dy);
      if (score > bestScore) {
        bestScore = score;
        bestX = expectedX + dx;
        bestY = expectedY + dy;
      }
    }
  }

  const fineLimit = Math.min(coarseStep, 4);
  const centerX = bestX;
  const centerY = bestY;
  for (let dy = -fineLimit; dy <= fineLimit; dy += 1) {
    for (let dx = -fineLimit; dx <= fineLimit; dx += 1) {
      const score = evaluate(centerX + dx, centerY + dy);
      if (score > bestScore) {
        bestScore = score;
        bestX = centerX + dx;
        bestY = centerY + dy;
      }
    }
  }

  return { x: bestX, y: bestY };
}

function detectSelectedOption(scores: number[]) {
  const indexed = scores.map((score, index) => ({ score, index }));
  indexed.sort((a, b) => b.score - a.score);
  const best = indexed[0];
  const second = indexed[1] ?? { score: 0, index: -1 };
  if (best.score < 0.18) return null;
  if (best.score - second.score >= 0.12) return best.index;
  if (best.score >= 0.42 && best.score - second.score >= 0.05) {
    return best.index;
  }
  return null;
}

export type ScannedSheetResult = {
  token: string;
  examId: string;
  enrollmentId: string;
  page: number;
  pageCount: number;
  answers: { globalIndex: number; selectedOption: number | null }[];
};

/**
 * پردازش کامل یک تصویر پاسخ‌برگ: خواندن بارکد، پیدا کردن گوشه‌ها و
 * تشخیص پاسخ‌های حبابی.
 */
export function scanAnswerSheetImage(
  imageData: ImageData,
  totalQuestions: number,
  onProgress?: (message: string) => void,
  options?: {
    examId?: string;
    enrollmentIds?: string[];
  },
): ScannedSheetResult {
  const expectedPages = getAnswerSheetPageCount(totalQuestions);
  let candidateTokens: string[] | undefined;
  if (options?.examId && options.enrollmentIds?.length) {
    candidateTokens = [];
    for (let page = 1; page <= expectedPages; page += 1) {
      for (const enrollmentId of options.enrollmentIds) {
        candidateTokens.push(
          buildAnswerSheetToken({
            examId: options.examId,
            enrollmentId,
            page,
            pageCount: expectedPages,
          }),
        );
      }
    }
  }

  onProgress?.("در حال خواندن کد QR/بارکد...");
  // ابتدا QR (روش اصلی برگه‌های جدید) و در صورت نبودن آن، بارکد خطی
  // برگه‌های چاپ‌شده قبلی را می‌خوانیم.
  const token =
    decodeAnswerSheetQrFromImageData(imageData) ??
    decodeBarcodeFromImageData(imageData, candidateTokens);
  if (!token) {
    throw new Error(
      "کد QR (یا بارکد) برگه خوانده نشد. تصویر باید واضح و صاف باشد.",
    );
  }
  const parsed = parseAnswerSheetToken(token);
  if (!parsed) {
    throw new Error("کد شناسایی برگه نامعتبر است.");
  }

  if (parsed.pageCount !== expectedPages) {
    throw new Error("تعداد صفحات برگه با تعداد سوالات آزمون هم‌خوانی ندارد.");
  }

  onProgress?.("در حال پیدا کردن نشانه‌های گوشه برگه...");
  const corners = detectSheetCorners(imageData);
  if (!corners) {
    throw new Error(
      "نشانه‌های مربعی گوشه برگه پیدا نشد. کل برگه باید در تصویر و با کیفیت مناسب باشد.",
    );
  }

  const gray = toGrayscale(imageData);
  const layout = buildAnswerSheetLayout(totalQuestions, parsed.page - 1);
  const byQuestion = new Map<number, number[]>();
  for (const bubble of layout.bubbles) {
    if (!byQuestion.has(bubble.globalIndex)) {
      byQuestion.set(bubble.globalIndex, [0, 0, 0, 0]);
    }
  }

  onProgress?.("در حال تشخیص حباب‌های پاسخ...");
  for (const bubble of layout.bubbles) {
    const mapped = mapSheetPointToImage(bubble.x, bubble.y, corners);
    const bubbleRadiusPx = bubble.r * corners.pxPerMm;
    const refined = refineBubbleCenter(
      gray,
      imageData.width,
      imageData.height,
      mapped.x,
      mapped.y,
      bubbleRadiusPx,
      corners.pxPerMm,
    );
    const darkness = sampleDarkness(
      gray,
      imageData.width,
      imageData.height,
      refined.x,
      refined.y,
      bubbleRadiusPx * 0.72,
    );
    const paperDarkness = ringDarkness(
      gray,
      imageData.width,
      imageData.height,
      refined.x,
      refined.y,
      bubbleRadiusPx * 1.55,
      8,
    );
    const scores = byQuestion.get(bubble.globalIndex)!;
    scores[bubble.optionIndex] = Math.max(
      0,
      darkness - paperDarkness * 0.85,
    );
  }

  const answers: { globalIndex: number; selectedOption: number | null }[] = [];
  for (const [globalIndex, scores] of byQuestion.entries()) {
    answers.push({
      globalIndex,
      selectedOption: detectSelectedOption(scores),
    });
  }
  answers.sort((a, b) => a.globalIndex - b.globalIndex);

  return {
    token,
    examId: parsed.examId,
    enrollmentId: parsed.enrollmentId,
    page: parsed.page,
    pageCount: parsed.pageCount,
    answers,
  };
}

export function loadImageFileToImageData(
  file: File,
  maxDimension = 1700,
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let width = img.naturalWidth;
        let height = img.naturalHeight;
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("امکان پردازش تصویر در مرورگر وجود ندارد");
        ctx.drawImage(img, 0, 0, width, height);
        const data = ctx.getImageData(0, 0, width, height);
        URL.revokeObjectURL(url);
        resolve(data);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("خواندن فایل تصویر ناموفق بود"));
    };
    img.src = url;
  });
}
