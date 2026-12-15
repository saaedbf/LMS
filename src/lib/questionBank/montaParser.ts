// Parser برای فایل HTML ذخیره‌شده از بانک سوال مونتا (SingleFile)
// این فایل فقط در سمت سرور استفاده می‌شود.

import { fractionToText } from "./formatMathText";

export type ParsedDifficulty = "EASY" | "MEDIUM" | "HARD";

export type ParsedBankQuestion = {
  sourceRef: string;
  text: string;
  options: string[];
  correctOption: number | null;
  difficulty: ParsedDifficulty;
  chapter: string | null;
  subtitle: string | null;
  lessonTitle: string | null;
  imageData: string | null;
  answerText: string | null;
};

export type MontaParseResult = {
  questions: ParsedBankQuestion[];
  warnings: string[];
  detectedLessonTitle: string | null;
  detectedChapter: string | null;
  detectedSubtitle: string | null;
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function toEnglishDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (ch) => {
    const p = PERSIAN_DIGITS.indexOf(ch);
    if (p >= 0) return String(p);
    const a = ARABIC_DIGITS.indexOf(ch);
    return a >= 0 ? String(a) : ch;
  });
}

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&#39;/gi, "'")
    .replace(/&#x2F;/gi, "/")
    .replace(/&#(\d+);/g, (_, code) =>
      String.fromCharCode(Number(code) || 32),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code) =>
      String.fromCharCode(parseInt(code, 16) || 32),
    );
}

function stripTags(html: string) {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  );
}

function cleanupText(value: string) {
  return value
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter((line, index, arr) => line.length > 0 || (index > 0 && arr[index - 1]))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const SUPERSCRIPTS: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  n: "ⁿ",
  i: "ⁱ",
};

const SUBSCRIPTS: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  o: "ₒ",
  x: "ₓ",
};

const GREEK: Record<string, string> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
};

const OPERATORS: Record<string, string> = {
  times: "×",
  div: "÷",
  cdot: "·",
  pm: "±",
  mp: "∓",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ne: "≠",
  neq: "≠",
  approx: "≈",
  equiv: "≡",
  infty: "∞",
  angle: "∠",
  triangle: "△",
  parallel: "∥",
  perp: "⊥",
  degree: "°",
  circ: "°",
  rightarrow: "→",
  leftarrow: "←",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  curvearrowright: "↷",
  checkmark: "✓",
  square: "□",
  blacksquare: "■",
  Box: "□",
  ast: "∗",
  star: "⋆",
  odot: "⊙",
  percent: "%",
};

function toSuper(value: string) {
  return value
    .split("")
    .map((ch) => SUPERSCRIPTS[ch] ?? ch)
    .join("");
}

function toSub(value: string) {
  return value
    .split("")
    .map((ch) => SUBSCRIPTS[ch] ?? ch)
    .join("");
}

/**
 * پیدا کردن محتوای یک گروه آکولادی با در نظر گرفتن آکولادهای تودرتو.
 */
function extractBraceGroup(source: string, openIndex: number) {
  if (source[openIndex] !== "{") return null;
  let depth = 0;
  for (let i = openIndex; i < source.length; i++) {
    const ch = source[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return { content: source.slice(openIndex + 1, i), end: i + 1 };
      }
    }
  }
  return null;
}

/**
 * جایگزینی دستور frac با کسر خوانا (با پشتیبانی از گروه‌های تودرتو).
 */
function replaceFracCommands(input: string) {
  let s = input;
  let guard = 0;

  while (guard++ < 100) {
    const match = /\\[dt]?frac\s*/.exec(s);
    if (!match) break;

    let index = match.index + match[0].length;

    const readArgument = () => {
      while (s[index] === " ") index += 1;
      if (s[index] === "{") {
        const group = extractBraceGroup(s, index);
        if (!group) return null;
        index = group.end;
        return group.content;
      }
      if (index < s.length) {
        const ch = s[index];
        index += 1;
        return ch;
      }
      return null;
    };

    const numerator = readArgument();
    const denominator = numerator === null ? null : readArgument();

    if (numerator === null || denominator === null) {
      s = s.slice(0, match.index) + s.slice(index);
      continue;
    }

    const replacement = fractionToText(
      mathToText(numerator),
      mathToText(denominator),
    );
    s = s.slice(0, match.index) + replacement + s.slice(index);
  }

  return s;
}

/**
 * جایگزینی رادیکال‌ها با شکل خوانا.
 */
function replaceSqrtCommands(input: string) {
  let s = input;
  let guard = 0;

  while (guard++ < 100) {
    const match = /\\sqrt\s*/.exec(s);
    if (!match) break;

    let index = match.index + match[0].length;
    let rootIndex = "";

    if (s[index] === "[") {
      const close = s.indexOf("]", index);
      if (close !== -1) {
        rootIndex = s.slice(index + 1, close);
        index = close + 1;
      }
    }

    while (s[index] === " ") index += 1;

    let value = "";
    if (s[index] === "{") {
      const group = extractBraceGroup(s, index);
      if (!group) {
        s = s.slice(0, match.index) + s.slice(index);
        continue;
      }
      value = group.content;
      index = group.end;
    } else if (index < s.length) {
      value = s[index];
      index += 1;
    }

    const prefix = rootIndex ? `${mathToText(rootIndex)}√` : "√";
    s = s.slice(0, match.index) + `${prefix}(${mathToText(value)})` + s.slice(index);
  }

  return s;
}

/**
 * حذف دستور underbrace و برچسب زیر آن، با نگه‌داشتن عبارت اصلی.
 */
function replaceUnderbraceCommands(input: string) {
  let s = input;
  let guard = 0;

  while (guard++ < 100) {
    const match = /\\underbrace\s*/.exec(s);
    if (!match) break;

    let index = match.index + match[0].length;
    while (s[index] === " ") index += 1;

    if (s[index] !== "{") {
      s = s.slice(0, match.index) + s.slice(index);
      continue;
    }

    const group = extractBraceGroup(s, index);
    if (!group) {
      s = s.slice(0, match.index) + s.slice(index);
      continue;
    }
    index = group.end;

    while (s[index] === " ") index += 1;
    if (s[index] === "_") {
      index += 1;
      while (s[index] === " ") index += 1;
      if (s[index] === "{") {
        const label = extractBraceGroup(s, index);
        if (label) index = label.end;
      } else if (index < s.length) {
        index += 1;
      }
    }

    s = s.slice(0, match.index) + group.content + s.slice(index);
  }

  return s;
}

/**
 * دستورهای overset/stackrel/underset: فقط عبارت اصلی را نگه می‌داریم.
 */
function replaceOversetCommands(input: string) {
  let s = input;
  let guard = 0;

  while (guard++ < 100) {
    const match = /\\(?:overset|stackrel|underset)\s*/.exec(s);
    if (!match) break;

    let index = match.index + match[0].length;
    while (s[index] === " ") index += 1;

    const top = s[index] === "{" ? extractBraceGroup(s, index) : null;
    if (!top) {
      s = s.slice(0, match.index) + s.slice(index);
      continue;
    }
    index = top.end;
    while (s[index] === " ") index += 1;

    const base = s[index] === "{" ? extractBraceGroup(s, index) : null;
    if (!base) {
      s = s.slice(0, match.index) + s.slice(index);
      continue;
    }
    index = base.end;

    s = s.slice(0, match.index) + base.content + s.slice(index);
  }

  return s;
}

/**
 * تبدیل ساده TeX به متن خوانا (بدون نیاز به کتابخانه ریاضی سمت کلاینت)
 */
export function mathToText(tex: string) {
  let s = decodeEntities(tex);

  // مونتا درصد را به شکل \%20 می‌نویسد؛ به شکل رایج فارسی «20٪» تبدیل می‌شود
  s = s
    .replace(/\\%\s*([0-9\u06F0-\u06F9\u0660-\u0669]+)/g, "$1٪")
    .replace(
      /\\percent\s*([0-9\u06F0-\u06F9\u0660-\u0669]+)/g,
      "$1٪",
    );

  s = s
    .replace(
      /\\(?:displaystyle|textstyle|scriptstyle|large|Large|LARGE|small|footnotesize|tiny|huge|Huge)\b/g,
      " ",
    )
    .replace(/\\left|\\right/g, " ")
    .replace(/\\[,;:!]/g, " ")
    .replace(/\\quad|\\qquad/g, " ")
    .replace(/\\begin\s*\{array\}(?:\{[^{}]*\})?/g, " ")
    .replace(/\\begin\s*\{[^{}]*\}/g, " ")
    .replace(/\\end\s*\{[^{}]*\}/g, " ")
    .replace(/\\hline\b/g, " ")
    .replace(/\\\\/g, "\n")
    .replace(/&/g, " | ")
    .replace(
      /\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt|operatorname|mbox|hbox)\s*\{/g,
      "{",
    );

  // کسرها، رادیکال‌ها و دستورهای تودرتو را تا حد امکان تخت می‌کنیم
  s = replaceOversetCommands(s);
  s = replaceUnderbraceCommands(s);
  s = replaceFracCommands(s);
  s = replaceSqrtCommands(s);

  s = s.replace(
    /\\(sin|cos|tan|cot|sec|csc|log|ln|lim|max|min|deg|det)\b/g,
    "$1",
  );

  s = s.replace(/\\([A-Za-z]+)/g, (full, name: string) => {
    if (GREEK[name]) return GREEK[name];
    if (OPERATORS[name]) return OPERATORS[name];
    return "";
  });

  s = s
    .replace(/\\%/g, "%")
    .replace(/\\&/g, "&")
    .replace(/\\#/g, "#")
    .replace(/\\_/g, "_")
    .replace(/\\\$/g, "$");

  s = s.replace(/\^\{?([0-9+\-ni]+)\}?/g, (_, value: string) => toSuper(value));
  s = s.replace(/_\{?([0-9a-zA-Z()+\-=]+)\}?/g, (_, value: string) =>
    toSub(value),
  );

  s = s
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\s*\|\s*/g, " | ")
    .trim();

  return s;
}

/**
 * پیدا کردن پایان یک تگ span با در نظر گرفتن تگ‌های تودرتو
 */
function findSpanEnd(html: string, openTagEndIndex: number) {
  let depth = 1;
  let i = openTagEndIndex;
  while (i < html.length && depth > 0) {
    const nextOpen = html.indexOf("<span", i);
    const nextClose = html.indexOf("</span", i);
    if (nextClose === -1) return html.length;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1;
      i = nextOpen + 5;
    } else {
      depth -= 1;
      i = nextClose + 6;
      const gt = html.indexOf(">", i);
      if (gt !== -1) i = gt + 1;
    }
  }
  return i;
}

/**
 * پیدا کردن پایان یک تگ div با در نظر گرفتن divهای تودرتو.
 */
function findDivEnd(html: string, contentStart: number) {
  let depth = 1;
  const re = /<div\b|<\/div\s*>/gi;
  re.lastIndex = contentStart;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[0].toLowerCase().startsWith("</")) depth -= 1;
    else depth += 1;
    if (depth === 0) return m.index;
  }
  return html.length;
}

/**
 * استخراج پاسخ تشریحی/توضیح پاسخ از بخش «answer» مونتا.
 * این بخش شامل توضیح راه‌حل یا پاسخ تشریحی سوال است و برای نمایش
 * به دانش‌آموز پس از آزمون ذخیره می‌شود.
 */
function extractAnswerText(block: string) {
  const answerIdMatch = block.match(
    /<div[^>]*\bid=["']?answer\d+["']?[^>]*>/i,
  );
  let searchFrom = 0;
  if (answerIdMatch?.index !== undefined) {
    searchFrom = answerIdMatch.index + answerIdMatch[0].length;
  }

  const divRe = /<div\b[^>]*>/gi;
  divRe.lastIndex = searchFrom;
  let m: RegExpExecArray | null;
  while ((m = divRe.exec(block))) {
    const tag = m[0];
    const classMatch = tag.match(
      /\bclass=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
    );
    const cls = classMatch
      ? classMatch[1] || classMatch[2] || classMatch[3] || ""
      : "";
    if (!/(^|\s)answer(\s|$)/i.test(cls)) continue;

    const innerStart = m.index + tag.length;
    const innerEnd = findDivEnd(block, innerStart);
    const inner = block.slice(innerStart, innerEnd);
    const text = cleanupText(stripTags(replaceFormulaSpans(inner))).trim();
    return text.length > 0 ? text : null;
  }

  return null;
}

/**
 * جایگزینی هر span فرمول با متن ریاضی خوانا
 * این کار از تکرار شدن خروجی katex-html جلوگیری می‌کند.
 */
function replaceFormulaSpans(html: string) {
  const openRe = /<span\s+class=["']?formula["']?[^>]*>/gi;
  const matches: { start: number; end: number }[] = [];
  let m: RegExpExecArray | null;

  while ((m = openRe.exec(html))) {
    const start = m.index;
    const tagEnd = html.indexOf(">", start);
    if (tagEnd === -1) continue;
    const end = findSpanEnd(html, tagEnd + 1);
    matches.push({ start, end });
    openRe.lastIndex = end;
  }

  let result = html;
  for (let i = matches.length - 1; i >= 0; i--) {
    const { start, end } = matches[i];
    const formulaHtml = result.slice(start, end);
    const annotation = formulaHtml.match(
      /<annotation[^>]*>([\s\S]*?)<\/annotation>/i,
    );
    let replacement = "";
    if (annotation) {
      replacement = mathToText(annotation[1]);
    } else {
      replacement = stripTags(
        formulaHtml.replace(
          /<span\s+class=["']?katex-html["']?[\s\S]*$/i,
          "",
        ),
      ).replace(/\s+/g, " ");
    }
    replacement = replacement.trim();
    result =
      result.slice(0, start) + (replacement ? ` ${replacement} ` : " ") + result.slice(end);
  }

  return result;
}

function normalizeDifficulty(raw: string | null | undefined): ParsedDifficulty {
  const v = (raw ?? "").trim();
  if (/خیلی\s*سخت|دشوار|very\s*hard/i.test(v)) return "HARD";
  if (/سخت|hard/i.test(v)) return "HARD";
  if (/آسان|easy/i.test(v)) return "EASY";
  return "MEDIUM";
}

function extractTopicTags(block: string) {
  let tooltip = "";
  const container = block.match(/<div[^>]*class=["']?[^"'>]*topic-tags[^>]*>/i);
  if (container) {
    const tt = container[0].match(
      /data-tooltip=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
    );
    tooltip = tt ? (tt[1] || tt[2] || tt[3] || "") : "";
  }

  const tags = tooltip
    .split("|")
    .map((t) => t.trim())
    .filter(Boolean);

  // در بعضی صفحات tooltip فقط فصل و زیرعنوان را دارد و نام درس
  // به صورت span جداگانه در هدر قرار می‌گیرد؛ پس spanها را هم اضافه می‌کنیم.
  const spanTags: string[] = [];
  const spanRe = /<span[^>]*class=["']?tag["']?[^>]*>([\s\S]*?)<\/span>/gi;
  let m: RegExpExecArray | null;
  while ((m = spanRe.exec(block))) {
    const t = stripTags(m[1]).trim();
    if (t) spanTags.push(t);
  }

  for (const tag of spanTags) {
    if (!tags.includes(tag)) tags.push(tag);
  }

  return tags;
}

const GRADE_WORDS = /(اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم|یازدهم|دوازدهم)/;

function classifyTags(tags: string[]) {
  let chapter: string | null = null;
  let lessonTitle: string | null = null;
  let subtitle: string | null = null;

  const used = new Set<number>();

  tags.forEach((tag, index) => {
    if (!chapter && /فصل/.test(tag)) {
      chapter = tag;
      used.add(index);
    }
  });

  tags.forEach((tag, index) => {
    if (used.has(index)) return;
    if (!lessonTitle && GRADE_WORDS.test(tag)) {
      lessonTitle = tag;
      used.add(index);
    }
  });

  const remaining = tags.filter((_, index) => !used.has(index));
  if (remaining.length > 0) subtitle = remaining[0];
  if (!chapter && remaining.length > 1) {
    chapter = remaining[1];
  }

  return { chapter, subtitle, lessonTitle };
}

function extractQuestionRegion(block: string) {
  const qMatch = block.match(
    /<div[^>]*\bclass=["']?question(?=["'\s>])[^>]*>/i,
  );
  if (!qMatch || qMatch.index === undefined) return "";
  const regionStart = qMatch.index + qMatch[0].length;
  const choiceStart = block
    .slice(regionStart)
    .search(/<div[^>]*elementname=["']?question\d+/i);
  const regionEnd =
    choiceStart === -1 ? block.length : regionStart + choiceStart;
  return block.slice(regionStart, regionEnd);
}

function extractChoices(block: string) {
  const choiceStart = block.search(
    /<div[^>]*elementname=["']?question\d+/i,
  );
  if (choiceStart === -1) return [];
  const answerStart = block
    .slice(choiceStart)
    .search(/<div[^>]*id=["']?answer\d+/i);
  const regionEnd =
    answerStart === -1 ? block.length : choiceStart + answerStart;
  const region = block.slice(choiceStart, regionEnd);

  const choices: string[] = [];
  const re = /<div[^>]*\bclass=["']?choice(?=["'\s>])[^>]*>([\s\S]*?)<\/div>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(region))) {
    let inner = m[1];
    const hasImage = /<img\b/i.test(inner);
    inner = replaceFormulaSpans(inner);
    let text = cleanupText(stripTags(inner)).replace(/\n+/g, " ").trim();
    if (!text && hasImage) text = "[تصویر]";
    if (text) choices.push(text);
  }
  return choices;
}

function extractImages(questionRegion: string) {
  const candidates: string[] = [];
  const imgRe = /<img\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = imgRe.exec(questionRegion))) {
    const tag = m[0];
    if (/avatar|is-32x32|is-rounded|ناظر علمی/i.test(tag)) continue;
    const srcMatch = tag.match(
      /\bsrc=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i,
    );
    if (!srcMatch) continue;
    const src = srcMatch[1] || srcMatch[2] || srcMatch[3] || "";
    if (!/^data:image\//i.test(src)) continue;
    if (src.length < 200) continue;
    if (src.length > 1_500_000) continue;
    candidates.push(src);
  }
  return candidates[0] ?? null;
}

export function parseMontaHtml(html: string): MontaParseResult {
  const questions: ParsedBankQuestion[] = [];
  const warnings: string[] = [];
  let detectedLessonTitle: string | null = null;
  let detectedChapter: string | null = null;
  let detectedSubtitle: string | null = null;

  const starts: { id: string; index: number }[] = [];
  const blockRe =
    /<div\s+id=["']?q(\d+)["']?\s+class=["']?[^"'>]*generate_exam/gi;
  let bm: RegExpExecArray | null;
  while ((bm = blockRe.exec(html))) {
    starts.push({ id: bm[1], index: bm.index });
  }

  if (starts.length === 0) {
    warnings.push(
      "هیچ سوالی در فایل پیدا نشد. مطمئن شوید فایل ذخیره‌شده صفحه «ساخت آزمون با بانک سوال» مونتا است.",
    );
    return {
      questions,
      warnings,
      detectedLessonTitle,
      detectedChapter,
      detectedSubtitle,
    };
  }

  for (let i = 0; i < starts.length; i++) {
    const start = starts[i].index;
    const end = i + 1 < starts.length ? starts[i + 1].index : html.length;
    const block = html.slice(start, end);

    const tags = extractTopicTags(block);
    const classified = classifyTags(tags);
    if (!detectedChapter && classified.chapter) detectedChapter = classified.chapter;
    if (!detectedSubtitle && classified.subtitle) detectedSubtitle = classified.subtitle;
    if (!detectedLessonTitle && classified.lessonTitle) detectedLessonTitle = classified.lessonTitle;

    const questionRegion = extractQuestionRegion(block);
    let text = "";
    if (questionRegion) {
      const withoutNumber = questionRegion
        .replace(
          /<div[^>]*class=["']?[^"'>]*BVOKUUD-J-xb[^>]*>[\s\S]*?<\/div>/i,
          " ",
        )
        .replace(/<a[^>]*id=["']?btnquestionmedia[^>]*>[\s\S]*?<\/a>/gi, " ");
      text = cleanupText(
        stripTags(replaceFormulaSpans(withoutNumber)),
      );
    }

    const options = extractChoices(block);
    const imageData = extractImages(questionRegion);
    const answerText = extractAnswerText(block);

    let correctOption: number | null = null;
    const answerMatch = block.match(
      /id=["']?answer\d+[\s\S]{0,5000}?گزینه\s*([0-9۰-۹٠-٩]+)/i,
    );
    if (answerMatch) {
      const n = Number(toEnglishDigits(answerMatch[1]));
      if (Number.isInteger(n) && n >= 1 && n <= options.length) {
        correctOption = n - 1;
      }
    }

    let difficulty: ParsedDifficulty = "MEDIUM";
    const difficulties = [
      ...block.matchAll(
        /data-tooltip=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
      ),
    ]
      .map((x) => x[1] || x[2] || x[3] || "")
      .filter((v) => /آسان|متوسط|سخت|دشوار/.test(v));
    if (difficulties.length > 0) {
      difficulty = normalizeDifficulty(difficulties[difficulties.length - 1]);
    }

    if (!text) {
      warnings.push(`سوال ${i + 1}: متن سوال استخراج نشد و نادیده گرفته شد.`);
      continue;
    }
    if (options.length < 2) {
      warnings.push(
        `سوال ${i + 1}: گزینه‌ها کامل استخراج نشدند (${options.length} گزینه) و نادیده گرفته شد.`,
      );
      continue;
    }
    if (correctOption === null) {
      warnings.push(
        `سوال ${i + 1}: گزینه صحیح مشخص نشد؛ به صورت «بدون پاسخ صحیح» ذخیره می‌شود.`,
      );
    }

    questions.push({
      sourceRef: starts[i].id,
      text,
      options,
      correctOption,
      difficulty,
      chapter: classified.chapter,
      subtitle: classified.subtitle,
      lessonTitle: classified.lessonTitle,
      imageData,
      answerText,
    });
  }

  return {
    questions,
    warnings,
    detectedLessonTitle,
    detectedChapter,
    detectedSubtitle,
  };
}
