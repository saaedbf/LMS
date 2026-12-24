// Parser برای فایل HTML ذخیره‌شده از بانک سوال مونتا (SingleFile)
// این فایل فقط در سمت سرور استفاده می‌شود.

import {
  fractionToText,
  isolateMathRuns,
  parseMathNodes,
  type MathDisplayNode,
} from "./formatMathText";

export type ParsedDifficulty = "EASY" | "MEDIUM" | "HARD";

export type ParsedQuestionType = "MULTIPLE_CHOICE" | "DESCRIPTIVE";

export type ParsedBankQuestion = {
  sourceRef: string;
  type: ParsedQuestionType;
  text: string;
  textHtml: string | null;
  options: string[];
  optionsHtml: string[];
  correctOption: number | null;
  difficulty: ParsedDifficulty;
  chapter: string | null;
  subtitle: string | null;
  lessonTitle: string | null;
  imageData: string | null;
  answerText: string | null;
  answerHtml: string | null;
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
 * پیدا کردن HTML داخلی بخش «answer» مونتا.
 * این بخش شامل توضیح راه‌حل یا پاسخ تشریحی سوال است.
 */
function findAnswerInner(block: string) {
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
    return block.slice(innerStart, innerEnd);
  }

  return null;
}

/**
 * استخراج متن ساده پاسخ تشریحی (برای جستجو و نمایش ساده).
 */
function extractAnswerText(block: string) {
  const inner = findAnswerInner(block);
  if (!inner) return null;
  const text = cleanupText(stripTags(replaceFormulaSpans(inner))).trim();
  return text.length > 0 ? text : null;
}

/**
 * استخراج پاسخ تشریحی غنی به شکل HTML امن و خوانا.
 * تصاویر (Data URL)، جدول‌ها و کسرهای واقعی حفظ می‌شوند.
 */
function extractAnswerHtml(block: string) {
  const inner = findAnswerInner(block);
  if (!inner) return null;
  const html = montaAnswerToHtml(inner);
  return html.length > 0 ? html : null;
}

/**
 * تشخیص پاسخ تشریحی واقعی (نه فقط تگ‌های خالی مثل <br> یا فرمول بدون محتوا).
 */
function hasMeaningfulAnswerHtml(html: string | null) {
  if (!html) return false;
  if (/<(?:img|table|svg|video)\b/i.test(html)) return true;
  const visible = decodeEntities(
    html
      .replace(/<annotation\b[\s\S]*?<\/annotation>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
  return visible.length > 0;
}

// ==========================================
// تبدیل پاسخ تشریحی مونتا به HTML امن
// ==========================================

const MATH_PLACEHOLDER_PREFIX = "\u0001MATH";

function escapeHtmlText(value: string) {
  return value.replace(/</g, "&lt;");
}

function escapeHtmlAttr(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderMathNodes(nodes: MathDisplayNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") {
        return escapeHtmlText(isolateMathRuns(node.value));
      }
      return `<span class="monta-mfrac" dir="ltr"><span class="monta-mnum">${renderMathNodes(
        node.numerator,
      )}</span><span class="monta-mden">${renderMathNodes(
        node.denominator,
      )}</span></span>`;
    })
    .join("");
}

/**
 * تقسیم محتوای TeX در سطح بالا (با احترام به آکولادها و کاراکترهای escape).
 */
function splitTexTopLevel(source: string, kind: "row" | "cell") {
  const parts: string[] = [];
  let buffer = "";
  let depth = 0;
  let i = 0;

  while (i < source.length) {
    const ch = source[i];

    if (ch === "\\") {
      if (kind === "row" && depth === 0 && source[i + 1] === "\\") {
        parts.push(buffer);
        buffer = "";
        i += 2;
        const optional = /^\s*\[[^\]]*\]/.exec(source.slice(i));
        if (optional) i += optional[0].length;
        continue;
      }
      buffer += ch;
      if (i + 1 < source.length) {
        buffer += source[i + 1];
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }

    if (ch === "{") depth += 1;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    else if (kind === "cell" && depth === 0 && ch === "&") {
      parts.push(buffer);
      buffer = "";
      i += 1;
      continue;
    }

    buffer += ch;
    i += 1;
  }

  parts.push(buffer);
  return parts;
}

/**
 * تبدیل array/matrix در TeX به جدول HTML واقعی (مثل جدول‌های مونتا).
 */
function texArrayToAnswerHtml(source: string): string | null {
  const beginRe = /\\(begin)\{(array|matrix|tabular)\}(\s*\{[^{}]*\})?/;
  const match = beginRe.exec(source);
  if (!match) return null;

  const env = match[2];
  const spec = match[3] ?? "";
  const bodyStart = match.index + match[0].length;

  const tokenRe = new RegExp(`\\\\(begin|end)\\{${env}\\}`, "g");
  tokenRe.lastIndex = bodyStart;
  let depth = 1;
  let endStart = -1;
  let endEnd = -1;
  let token: RegExpExecArray | null;
  while ((token = tokenRe.exec(source))) {
    if (token[1] === "begin") depth += 1;
    else {
      depth -= 1;
      if (depth === 0) {
        endStart = token.index;
        endEnd = token.index + token[0].length;
        break;
      }
    }
  }
  if (endStart === -1) return null;

  const before = source.slice(0, match.index);
  const body = source.slice(bodyStart, endStart);
  const after = source.slice(endEnd);

  // ماتریس‌های تک‌سلولی فقط برای چیدمان برچسب هستند؛ به جدول تبدیل نمی‌شوند.
  if (!/[&]|\\\\|\\hline\b/.test(body)) return null;

  const rows = splitTexTopLevel(body, "row")
    .map((row) =>
      splitTexTopLevel(row, "cell").map((cell) =>
        cell.replace(/\\hline\b/g, " ").trim(),
      ),
    )
    .filter((cells) => cells.some((cell) => cell.length > 0));

  const columnCount = Math.max(1, ...rows.map((cells) => cells.length));
  const bordered = /\|/.test(spec) || /\\hline\b/.test(body);

  const rowsHtml = rows
    .map((cells) => {
      const cellsHtml: string[] = [];
      for (let index = 0; index < columnCount; index += 1) {
        cellsHtml.push(
          `<td dir="auto">${texToAnswerHtml(cells[index] ?? "")}</td>`,
        );
      }
      return `<tr>${cellsHtml.join("")}</tr>`;
    })
    .join("");

  const beforeHtml = texToAnswerHtml(before);
  const afterHtml = texToAnswerHtml(after);

  return `${beforeHtml}<table class="monta-math-table${
    bordered ? " monta-math-table-bordered" : ""
  }" dir="ltr"><tbody>${rowsHtml}</tbody></table>${afterHtml}`;
}

function texToAnswerHtml(tex: string): string {
  const source = decodeEntities(tex).trim();
  if (!source) return "";

  const table = texArrayToAnswerHtml(source);
  if (table !== null) return table;

  return renderMathNodes(parseMathNodes(mathToText(source)));
}

/**
 * جایگزینی هر span فرمول با یک HTML آماده (کسر و جهت‌دهی صحیح).
 * از placeholder استفاده می‌کنیم تا پاک‌سازی HTML به خروجی ریاضی دست نزند.
 */
function replaceFormulaSpansWithMathPlaceholders(
  html: string,
  blocks: string[],
) {
  const openRe = /<span\b[^>]*>/gi;
  const ranges: { start: number; end: number; placeholder: string }[] = [];
  let m: RegExpExecArray | null;

  while ((m = openRe.exec(html))) {
    const tag = m[0];
    const classMatch = tag.match(
      /\bclass=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
    );
    const cls = classMatch
      ? classMatch[1] || classMatch[2] || classMatch[3] || ""
      : "";
    if (!/(^|\s)formula(\s|$)/i.test(cls)) continue;

    const tagEnd = html.indexOf(">", m.index);
    if (tagEnd === -1) continue;
    const end = findSpanEnd(html, tagEnd + 1);
    const formulaHtml = html.slice(m.index, end);

    // همان HTML کا‌تکسی که مونتا ساخته است نگه داشته می‌شود؛ بازنویسی TeX
    // به متن ساده باعث از بین رفتن رادیکال، توان، براکت و چیدمان دقیق می‌شد.
    let rendered = sanitizeFormulaHtml(formulaHtml);

    if (!rendered.trim()) {
      const annotation = formulaHtml.match(
        /<annotation[^>]*>([\s\S]*?)<\/annotation>/i,
      );
      rendered = annotation
        ? texToAnswerHtml(annotation[1])
        : escapeHtmlText(
            stripTags(
              formulaHtml.replace(
                /<span\s+class=["']?katex-html["']?[\s\S]*$/i,
                "",
              ),
            ).replace(/\s+/g, " ").trim(),
          );
    }

    const placeholder = `${MATH_PLACEHOLDER_PREFIX}${blocks.length}\u0001`;
    blocks.push(rendered);
    ranges.push({ start: m.index, end, placeholder });
    openRe.lastIndex = end;
  }

  let result = html;
  for (let index = ranges.length - 1; index >= 0; index -= 1) {
    const range = ranges[index];
    result =
      result.slice(0, range.start) + range.placeholder + result.slice(range.end);
  }
  return result;
}

function findTagEnd(html: string, start: number) {
  let quote = "";
  for (let i = start + 1; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return i;
    }
  }
  return -1;
}

function readHtmlAttribute(attrs: string, name: string) {
  const re = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i",
  );
  const m = attrs.match(re);
  if (!m) return null;
  return decodeEntities(m[1] ?? m[2] ?? m[3] ?? "");
}

/**
 * برچسب‌های داخل فرمول کا‌تکس (HTML و MathML و SVG). این بخش جداگانه
 * پاک‌سازی می‌شود تا ساختار دقیق فرمول دست‌نخورده بماند.
 */
const FORMULA_ALLOWED_TAGS = new Set([
  "span",
  "br",
  "math",
  "semantics",
  "annotation",
  "mrow",
  "mstyle",
  "mfrac",
  "mn",
  "mo",
  "mi",
  "mtext",
  "mspace",
  "msup",
  "msub",
  "msubsup",
  "msqrt",
  "mroot",
  "mtable",
  "mtr",
  "mtd",
  "mlabeledtr",
  "mover",
  "munder",
  "munderover",
  "mphantom",
  "mpadded",
  "menclose",
  "mglyph",
  "mmultiscripts",
  "mprescripts",
  "none",
  "merror",
  "maction",
  "svg",
  "g",
  "path",
  "line",
  "rect",
  "circle",
  "ellipse",
  "polygon",
  "polyline",
  "usebox",
  "use",
  "defs",
  "title",
  "desc",
]);

const FORMULA_VOID_TAGS = new Set(["br"]);

function isDangerousAttrName(name: string) {
  const lower = name.toLowerCase();
  return (
    lower.startsWith("on") ||
    lower === "href" ||
    lower === "xlink:href" ||
    lower === "src" ||
    lower === "srcdoc" ||
    lower === "formaction"
  );
}

function sanitizeInlineStyle(value: string | null) {
  if (!value) return null;
  const style = value.trim();
  if (!style) return null;
  if (
    /(?:expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding|@import|url\s*\()/i.test(
      style,
    )
  ) {
    return null;
  }
  return style;
}

function sanitizeClass(value: string | null) {
  if (!value) return null;
  const cleaned = value.replace(/[<>"']/g, " ").replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, 300) : null;
}

/**
 * پاک‌سازی محافظه‌کارانهٔ فرمول: تگ‌های کا‌تکس/MathML/SVG و کلاس‌ها و
 * استایل‌های چیدمانی حفظ می‌شوند، ولی اسکریپت و آدرس‌های خطرناک حذف می‌شوند.
 */
function sanitizeFormulaHtml(html: string) {
  let output = "";
  let i = 0;

  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      output += html.slice(i);
      break;
    }
    if (lt > i) output += html.slice(i, lt);

    if (html.startsWith("<!--", lt)) {
      const commentEnd = html.indexOf("-->", lt + 4);
      i = commentEnd === -1 ? html.length : commentEnd + 3;
      continue;
    }

    const gt = findTagEnd(html, lt);
    if (gt === -1) {
      output += escapeHtmlText(html.slice(lt));
      break;
    }

    const rawTag = html.slice(lt, gt + 1);
    i = gt + 1;

    const parsed = /^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)\b([\s\S]*?)>$/.exec(
      rawTag,
    );
    if (!parsed) continue;

    const closing = parsed[1] === "/";
    const name = parsed[2].toLowerCase();
    let attrs = parsed[3] ?? "";
    const selfClosing = /\/\s*$/.test(attrs);
    if (selfClosing) attrs = attrs.replace(/\/\s*$/, "");

    if (!FORMULA_ALLOWED_TAGS.has(name)) continue;

    if (closing) {
      if (!FORMULA_VOID_TAGS.has(name)) output += `</${name}>`;
      continue;
    }

    const extra: string[] = [];
    const attrRe =
      /([^\s"'=<>`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let attr: RegExpExecArray | null;
    while ((attr = attrRe.exec(attrs))) {
      const attrName = attr[1];
      if (!/^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/.test(attrName)) continue;
      if (isDangerousAttrName(attrName)) continue;
      const rawValue = attr[2] ?? attr[3] ?? attr[4] ?? "";
      if (attrName.toLowerCase() === "style") {
        const style = sanitizeInlineStyle(rawValue);
        if (style) extra.push(`style="${escapeHtmlAttr(style)}"`);
        continue;
      }
      if (attrName.toLowerCase() === "class") {
        const cls = sanitizeClass(rawValue);
        if (cls) extra.push(`class="${escapeHtmlAttr(cls)}"`);
        continue;
      }
      extra.push(`${attrName}="${escapeHtmlAttr(rawValue)}"`);
    }

    if (name === "br") {
      output += "<br />";
      continue;
    }

    output += `<${name}${extra.length ? ` ${extra.join(" ")}` : ""}${
      selfClosing ? " /" : ""
    }>`;
  }

  return output;
}

const ANSWER_ALLOWED_TAGS = new Set([
  "div",
  "p",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "small",
  "sub",
  "sup",
  "span",
  "br",
  "hr",
  "img",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "td",
  "th",
  "ul",
  "ol",
  "li",
  "blockquote",
]);

const ANSWER_VOID_TAGS = new Set(["br", "hr", "img"]);

// محتوای این تگ‌ها کاملاً حذف می‌شود (اسکریپت/استایل/رسانه/فرم).
const ANSWER_DROP_CONTENT_TAGS = new Set([
  "script",
  "style",
  "svg",
  "math",
  "iframe",
  "object",
  "embed",
  "noscript",
  "template",
  "canvas",
  "video",
  "audio",
  "form",
  "select",
  "textarea",
  "button",
]);

/**
 * پاک‌سازی HTML پاسخ تشریحی: فقط تگ‌ها و ویژگی‌های امن می‌مانند.
 */
function sanitizeAnswerHtml(html: string) {
  let output = "";
  let i = 0;

  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      output += escapeHtmlText(html.slice(i));
      break;
    }
    if (lt > i) output += escapeHtmlText(html.slice(i, lt));

    if (html.startsWith("<!--", lt)) {
      const commentEnd = html.indexOf("-->", lt + 4);
      i = commentEnd === -1 ? html.length : commentEnd + 3;
      continue;
    }

    const gt = findTagEnd(html, lt);
    if (gt === -1) {
      output += escapeHtmlText(html.slice(lt));
      break;
    }

    const rawTag = html.slice(lt, gt + 1);
    i = gt + 1;

    const parsed = /^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>$/.exec(
      rawTag,
    );
    if (!parsed) {
      output += escapeHtmlText(rawTag);
      continue;
    }

    const closing = parsed[1] === "/";
    const name = parsed[2].toLowerCase();
    const attrs = parsed[3] ?? "";

    if (!ANSWER_ALLOWED_TAGS.has(name)) {
      if (!closing && ANSWER_DROP_CONTENT_TAGS.has(name)) {
        const closeRe = new RegExp(`</\\s*${name}\\s*>`, "i");
        const rest = html.slice(i);
        const closeMatch = closeRe.exec(rest);
        if (closeMatch) i += closeMatch.index + closeMatch[0].length;
      }
      continue;
    }

    if (closing) {
      if (!ANSWER_VOID_TAGS.has(name)) output += `</${name}>`;
      continue;
    }

    if (name === "br") {
      output += "<br />";
      continue;
    }
    if (name === "hr") {
      output += "<hr />";
      continue;
    }
    if (name === "img") {
      const rawSrc = readHtmlAttribute(attrs, "src");
      if (
        !rawSrc ||
        !/^data:image\/(?:png|jpe?g|gif|webp|svg\+xml);base64,/i.test(rawSrc)
      ) {
        continue;
      }
      const extra: string[] = [];
      const originalClass = sanitizeClass(readHtmlAttribute(attrs, "class"));
      extra.push(
        `class="${escapeHtmlAttr(
          originalClass ? `monta-img ${originalClass}` : "monta-img",
        )}"`,
      );

      const style = sanitizeInlineStyle(readHtmlAttribute(attrs, "style"));
      if (style) extra.push(`style="${escapeHtmlAttr(style)}"`);

      const align = readHtmlAttribute(attrs, "align");
      if (align && /^(left|right|center)$/i.test(align)) {
        extra.push(`align="${align.toLowerCase()}"`);
      }

      for (const dimension of ["width", "height"]) {
        const value = readHtmlAttribute(attrs, dimension);
        if (
          value &&
          /^\d{1,5}(?:\.\d+)?(?:%|px|em|rem|cm|mm|in|pt)?$/i.test(value)
        ) {
          extra.push(`${dimension}="${value}"`);
        }
      }

      const src = normalizeSvgDataUrl(rawSrc);
      output += `<img ${extra.join(" ")} src="${escapeHtmlAttr(
        src,
      )}" alt="" />`;
      continue;
    }

    const extra: string[] = [];

    const originalClass = sanitizeClass(readHtmlAttribute(attrs, "class"));
    if (originalClass) {
      extra.push(`class="${escapeHtmlAttr(originalClass)}"`);
    }

    const style = sanitizeInlineStyle(readHtmlAttribute(attrs, "style"));
    if (style) {
      extra.push(`style="${escapeHtmlAttr(style)}"`);
    }

    const dir = readHtmlAttribute(attrs, "dir");
    if (dir && /^(rtl|ltr|auto)$/i.test(dir)) {
      extra.push(`dir="${dir.toLowerCase()}"`);
    }

    const align = readHtmlAttribute(attrs, "align");
    if (align && /^(left|right|center)$/i.test(align)) {
      extra.push(`align="${align.toLowerCase()}"`);
    }

    for (const dimension of ["width", "height"]) {
      if (name !== "table" && name !== "td" && name !== "th") continue;
      const value = readHtmlAttribute(attrs, dimension);
      if (
        value &&
        /^\d{1,5}(?:\.\d+)?(?:%|px|em|rem|cm|mm|in|pt)?$/i.test(value)
      ) {
        extra.push(`${dimension}="${value}"`);
      }
    }

    if (name === "td" || name === "th") {
      const colspan = readHtmlAttribute(attrs, "colspan");
      const rowspan = readHtmlAttribute(attrs, "rowspan");
      if (colspan && /^\d{1,2}$/.test(colspan)) {
        extra.push(`colspan="${colspan}"`);
      }
      if (rowspan && /^\d{1,2}$/.test(rowspan)) {
        extra.push(`rowspan="${rowspan}"`);
      }

      const valign = readHtmlAttribute(attrs, "valign");
      if (valign && /^(top|middle|bottom)$/i.test(valign)) {
        extra.push(`valign="${valign.toLowerCase()}"`);
      }
    }

    if (name === "table") {
      for (const attrName of ["cellspacing", "cellpadding", "border"]) {
        const value = readHtmlAttribute(attrs, attrName);
        if (value && /^\d{1,2}$/.test(value)) {
          extra.push(`${attrName}="${value}"`);
        }
      }
    }

    output += `<${name}${extra.length ? ` ${extra.join(" ")}` : ""}>`;
  }

  return output;
}

/**
 * تبدیل پاسخ تشریحی خام مونتا به HTML امن و خوانا.
 */
export function montaAnswerToHtml(raw: string) {
  const mathBlocks: string[] = [];
  const withPlaceholders = replaceFormulaSpansWithMathPlaceholders(
    raw,
    mathBlocks,
  );
  const safeHtml = sanitizeAnswerHtml(withPlaceholders);

  return safeHtml
    .replace(new RegExp(`${MATH_PLACEHOLDER_PREFIX}(\\d+)\\u0001`, "g"), (_, index: string) => {
      return mathBlocks[Number(index)] ?? "";
    })
    .replace(/(?:\s*<br\s*\/?>\s*){3,}/gi, "<br /><br />")
    .trim();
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

const INVISIBLE_BIDI_CHARS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const ARABIC_DIACRITICS = /[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g;

/**
 * پاک‌سازی برچسب‌های موضوعی مونتا بدون آسیب به متن اصلی.
 * کاراکترهای جهت‌دهی و فاصله‌های ابتدا/انتهای برچسب حذف می‌شوند ولی
 * نیم‌فاصلهٔ داخل کلمات فارسی و اعراب عربی حفظ می‌شوند.
 */
function cleanMetadataTag(value: string) {
  return value
    .replace(INVISIBLE_BIDI_CHARS, "")
    .replace(/^[\s\u200c\u200d]+|[\s\u200c\u200d]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * نسخهٔ نرمال‌شده برای تشخیص نوع برچسب (درس/فصل/بخش/نام کتاب).
 * اعراب عربی و نیم‌فاصله حذف می‌شوند تا «الدَّرْسُ» هم به‌عنوان درس شناخته شود.
 */
function metadataMatchKey(value: string) {
  return cleanMetadataTag(value)
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[\u200c\u200d]/g, "")
    .replace(/\s+/g, " ")
    .trim();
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
    .map((t) => cleanMetadataTag(decodeEntities(t)))
    .filter(Boolean);

  // در بعضی صفحات tooltip فقط فصل و زیرعنوان را دارد و نام درس
  // به صورت span جداگانه در هدر قرار می‌گیرد؛ پس spanها را هم اضافه می‌کنیم.
  const spanTags: string[] = [];
  const spanRe = /<span[^>]*class=["']?tag["']?[^>]*>([\s\S]*?)<\/span>/gi;
  let m: RegExpExecArray | null;
  while ((m = spanRe.exec(block))) {
    const t = cleanMetadataTag(stripTags(m[1]));
    if (t && !spanTags.includes(t)) spanTags.push(t);
  }

  for (const tag of spanTags) {
    if (!tags.includes(tag)) tags.push(tag);
  }

  return tags;
}

const GRADE_WORDS =
  /(?:اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم|یازدهم|دوازدهم)/;

/**
 * تشخیص نوع هر برچسب موضوعی مونتا در حالت‌های مختلف:
 *  - «فصل ...» + «درس ...» + نام کتاب (مثل مطالعات اجتماعی)
 *  - «فصل ...» + بخش/زیرعنوان + نام کتاب (مثل ریاضی)
 *  - فقط «درس ...» + بخش (مثل انگلیسی و عربی، حتی با اعراب)
 *  - فقط «درس ...» + نام کتاب (مثل از من تا خدا)
 */
function classifyTags(tags: string[]) {
  let chapter: string | null = null;
  let lessonTitle: string | null = null;
  let subtitle: string | null = null;

  const entries = tags
    .map((tag) => ({ tag: cleanMetadataTag(tag), key: metadataMatchKey(tag) }))
    .filter((entry) => entry.tag.length > 0);
  const used = new Set<number>();

  const isChapterKey = (key: string) =>
    /^فصل(?:\s|$|:|-)/.test(key) || /^chapter(?:\s|$|:|-)/i.test(key);
  const isLessonKey = (key: string) =>
    /^(?:ال)?درس(?:\s|$|:|-)/.test(key) || /^lesson(?:\s|$|:|-)/i.test(key);

  entries.forEach((entry, index) => {
    if (!chapter && isChapterKey(entry.key)) {
      chapter = entry.tag;
      used.add(index);
    }
  });

  entries.forEach((entry, index) => {
    if (used.has(index)) return;
    if (!lessonTitle && isLessonKey(entry.key)) {
      lessonTitle = entry.tag;
      used.add(index);
    }
  });

  const remaining = entries.filter((_, index) => !used.has(index));

  // آخرین برچسب باقی‌مانده در فایل‌های مونتا معمولاً نام کتاب/پایه است
  // (مثل «ریاضی هفتم» یا «از من تا خدا (تربیت دینی) هفتم»). این برچسب
  // نباید به‌عنوان فصل یا زیرعنوان ذخیره شود.
  if (remaining.length > 0) {
    const last = remaining[remaining.length - 1];
    const lastKey = last.key;
    const looksLikeBookTitle =
      !isChapterKey(lastKey) &&
      !isLessonKey(lastKey) &&
      !/(?:تمرین|آزمون|بخش|مبحث|موضوع)/.test(lastKey) &&
      new RegExp(`${GRADE_WORDS.source}\\s*$`).test(lastKey);
    if (looksLikeBookTitle) remaining.pop();
  }

  if (remaining.length > 0) subtitle = remaining[0].tag;

  return { chapter, subtitle, lessonTitle };
}

function extractQuestionRegion(block: string) {
  const qMatch = block.match(
    /<div[^>]*\bclass=["']?question(?=["'\s>])[^>]*>/i,
  );
  if (!qMatch || qMatch.index === undefined) return "";
  const regionStart = qMatch.index + qMatch[0].length;
  const regionEnd = findDivEnd(block, regionStart);
  return block.slice(regionStart, regionEnd);
}

/**
 * استخراج گزینه‌ها همراه با همان HTML اصلی مونتا (کسر، تصویر، جدول).
 * از استخراج متوازن div استفاده می‌کنیم تا گزینه‌هایی که داخلشان div
 * (مثل table-container) دارند کامل خوانده شوند.
 */
function extractChoices(block: string) {
  const choiceStart = block.search(
    /<div[^>]*elementname=["']?question\d+/i,
  );
  if (choiceStart === -1) {
    return { texts: [] as string[], htmls: [] as string[], count: 0 };
  }
  const answerStart = block
    .slice(choiceStart)
    .search(/<div[^>]*id=["']?answer\d+/i);
  const regionEnd =
    answerStart === -1 ? block.length : choiceStart + answerStart;
  const region = block.slice(choiceStart, regionEnd);

  const texts: string[] = [];
  const htmls: string[] = [];
  let count = 0;

  const openRe = /<div\b[^>]*\bclass=["']?choice(?=["'\s>])[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = openRe.exec(region))) {
    count += 1;
    const innerStart = m.index + m[0].length;
    const innerEnd = findDivEnd(region, innerStart);
    const inner = region.slice(innerStart, innerEnd);
    openRe.lastIndex = innerEnd;

    const hasImage = /<img\b/i.test(inner);
    const text = cleanupText(stripTags(replaceFormulaSpans(inner)))
      .replace(/\n+/g, " ")
      .trim();
    if (!text && !hasImage) continue;

    texts.push(text || "[تصویر]");
    htmls.push(montaAnswerToHtml(inner).trim());
  }

  return { texts, htmls, count };
}

const QUESTION_NUMBER_DIGITS = "[0-9۰-۹٠-٩]+";

/**
 * حذف شماره سوال مونتا (شماره‌ای که کنار صورت سوال چاپ می‌شود).
 * کلاس‌های CSS مونتا با هر بار build تغییر می‌کنند؛ پس الگو را بر اساس
 * ساختار ثابت «div کلاس -xb که یک span کلاس -Kb با عدد دارد» می‌شناسیم.
 */
function stripQuestionNumber(html: string) {
  const numberSpan = String.raw`<span\b[^>]*\bclass=(?:"[^"]*-Kb[^"]*"|'[^']*-Kb[^']*'|[^\s>]*-Kb[^\s>]*)[^>]*>\s*${QUESTION_NUMBER_DIGITS}\s*<\/span>`;
  const wrapper = new RegExp(
    String.raw`<div\b[^>]*\bclass=(?:"[^"]*-xb[^"]*"|'[^']*-xb[^']*'|[^\s>]*-xb[^\s>]*)[^>]*>\s*${numberSpan}[\s\S]*?<\/div>`,
    "gi",
  );
  const spanOnly = new RegExp(numberSpan, "gi");
  return html.replace(wrapper, " ").replace(spanOnly, " ");
}

/**
 * استخراج HTML اصلی صورت سوال (بدون شماره سوال و دکمه‌های رسانه مونتا).
 */
function extractQuestionHtml(questionRegion: string) {
  if (!questionRegion.trim()) return null;
  const cleaned = stripQuestionNumber(questionRegion).replace(
    /<a\b[^>]*id=["']?btnquestionmedia[^>]*>[\s\S]*?<\/a>/gi,
    " ",
  );
  const html = montaAnswerToHtml(cleaned).trim();
  return html.length > 0 ? html : null;
}

/**
 * برخی تصاویر SVG داخل فایل مونتا با کدگذاری UTF-16 ذخیره شده‌اند
 * (مثل فایل‌هایی که اسکریپت مونتا با کاراکترهای دو بایتی تولید می‌کند).
 * مرورگرها این Data URLها را همیشه نمایش نمی‌دهند؛ پس آن‌ها را به UTF-8
 * تبدیل می‌کنیم تا تصویر در همه مرورگرها نمایش داده شود.
 */
function normalizeSvgDataUrl(src: string) {
  const match = /^data:image\/svg\+xml;base64,([\s\S]+)$/i.exec(src);
  if (!match) return src;
  const toUtf8DataUrl = (text: string) => {
    // اعلان XML باید با کدگذاری جدید (UTF-8) هماهنگ شود، وگرنه مرورگر
    // ممکن است فایل را دوباره به اشتباه UTF-16 تفسیر کند.
    const fixed = text
      .replace(/^\uFEFF/, "")
      .replace(
        /(<\?xml[^>]*?)\bencoding\s*=\s*["'][^"']*["']/i,
        '$1encoding="UTF-8"',
      );
    return `data:image/svg+xml;base64,${Buffer.from(fixed, "utf8").toString(
      "base64",
    )}`;
  };
  try {
    const buffer = Buffer.from(match[1], "base64");
    if (buffer.length > 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
      return toUtf8DataUrl(buffer.subarray(2).toString("utf16le"));
    }
    if (buffer.length > 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
      const swapped = Buffer.from(buffer.subarray(2));
      for (let i = 0; i + 1 < swapped.length; i += 2) {
        const swap = swapped[i];
        swapped[i] = swapped[i + 1];
        swapped[i + 1] = swap;
      }
      return toUtf8DataUrl(swapped.toString("utf16le"));
    }
  } catch {
    return src;
  }
  return src;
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
    candidates.push(normalizeSvgDataUrl(src));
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

  // فایل‌های کاملاً تشریحی مونتا هیچ گزینه‌ای با کلاس choice ندارند؛ در این
  // فایل‌ها حتی اگر پاسخ تشریحی خالی باشد سوال با نوع تشریحی وارد می‌شود.
  // در فایل‌های ترکیبی/تستی، بلوک بدون choice فقط وقتی تشریحی است که پاسخ
  // تشریحی داشته باشد؛ در غیر این صورت یک سوال تستی/بند ناقص است.
  const fileHasChoiceMarkup = /class=["']?choice(?=["'\s>])/i.test(html);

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
      const withoutNumber = stripQuestionNumber(questionRegion).replace(
        /<a[^>]*id=["']?btnquestionmedia[^>]*>[\s\S]*?<\/a>/gi,
        " ",
      );
      text = cleanupText(
        stripTags(replaceFormulaSpans(withoutNumber)),
      );
    }

    const choices = extractChoices(block);
    const options = choices.texts;
    const optionsHtml = choices.htmls;
    const imageData = extractImages(questionRegion);
    const textHtml = extractQuestionHtml(questionRegion);
    const answerText = extractAnswerText(block);
    const rawAnswerHtml = extractAnswerHtml(block);
    const answerHtml = hasMeaningfulAnswerHtml(rawAnswerHtml)
      ? rawAnswerHtml
      : null;

    if (!text) {
      warnings.push(`سوال ${i + 1}: متن سوال استخراج نشد و آپلود نشد.`);
      continue;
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

    const hasChoiceStructure = choices.count > 0;
    const hasDescriptiveAnswer = Boolean(answerText || answerHtml);
    const isDescriptive =
      !hasChoiceStructure && (!fileHasChoiceMarkup || hasDescriptiveAnswer);

    if (isDescriptive) {
      questions.push({
        sourceRef: starts[i].id,
        type: "DESCRIPTIVE",
        text,
        textHtml,
        options: [],
        optionsHtml: [],
        correctOption: null,
        difficulty,
        chapter: classified.chapter,
        subtitle: classified.subtitle,
        lessonTitle: classified.lessonTitle,
        imageData,
        answerText,
        answerHtml,
      });
      continue;
    }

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

    if (options.length < 2) {
      warnings.push(
        `سوال ${i + 1}: گزینه‌ها کامل استخراج نشدند (${options.length} گزینه) و آپلود نشد.`,
      );
      continue;
    }
    // فقط سوالات تستی (چندگزینه‌ای) در این مسیر وارد می‌شوند؛ سوالی که
    // حداقل دو گزینه یا پاسخ صحیح مشخص ندارد ناقص است و نباید ثبت شود.
    if (correctOption === null) {
      warnings.push(
        `سوال ${i + 1}: پاسخ صحیح مشخص نیست و آپلود نشد.`,
      );
      continue;
    }

    questions.push({
      sourceRef: starts[i].id,
      type: "MULTIPLE_CHOICE",
      text,
      textHtml,
      options,
      optionsHtml,
      correctOption,
      difficulty,
      chapter: classified.chapter,
      subtitle: classified.subtitle,
      lessonTitle: classified.lessonTitle,
      imageData,
      answerText,
      answerHtml,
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
