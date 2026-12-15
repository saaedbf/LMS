// ابزار نمایش متن سوالات ریاضی (مخصوصاً ورودی مونتا) در محیط راست‌به‌چپ
// کسرها با یک نشانه‌گذاری سبک در متن ذخیره می‌شوند و هنگام نمایش به شکل
// «صورت / خط کسری / مخرج» رندر می‌شوند (مثل مونتا).

// Left-to-Right Isolate / Pop Directional Isolate
const LRI = "\u2066";
const PDI = "\u2069";

// نشانه‌گذاری کسر: ⟦frac⟦صورت⟧⟦مخرج⟧⟧
const FRACTION_PREFIX = "⟦frac";
const GROUP_OPEN = "⟦";
const GROUP_CLOSE = "⟧";

export type MathDisplayNode =
  | { type: "text"; value: string }
  | {
      type: "fraction";
      numerator: MathDisplayNode[];
      denominator: MathDisplayNode[];
    };

/**
 * ساخت نشانه کسر برای ذخیره در متن سوال.
 */
export function fractionMarker(numerator: string, denominator: string) {
  return `${FRACTION_PREFIX}${GROUP_OPEN}${numerator}${GROUP_CLOSE}${GROUP_OPEN}${denominator}${GROUP_CLOSE}${GROUP_CLOSE}`;
}

/**
 * تبدیل کسر به نشانه ذخیره‌سازی. پارسر مونتا از این تابع استفاده می‌کند.
 */
export function fractionToText(num: string, den: string) {
  const n = String(num ?? "").trim();
  const d = String(den ?? "").trim();
  if (!n && !d) return "";
  if (!n) return d;
  if (!d) return n;
  return fractionMarker(n, d);
}

// کسرهای قدیمی که نسخه‌های قبلی پارسر به شکل (1)/(4) ذخیره کرده‌اند
const LEGACY_FRACTION_RE =
  /\(\s*([^()\n]*?)\s*\)\s*\/\s*\(\s*([^()\n]*?)\s*\)/g;

// درصدهای قدیمی که به شکل %20 ذخیره شده‌اند
const LEGACY_PERCENT_RE =
  /(^|[\s(])%([0-9\u06F0-\u06F9\u0660-\u0669]+)/g;

function normalizeLegacyMath(input: string) {
  return input
    .replace(LEGACY_FRACTION_RE, (_, num: string, den: string) =>
      fractionMarker(num, den),
    )
    .replace(
      LEGACY_PERCENT_RE,
      (_, before: string, num: string) => `${before}${num}٪`,
    );
}

function readGroup(source: string, openIndex: number) {
  if (source[openIndex] !== GROUP_OPEN) return null;
  let depth = 0;
  for (let i = openIndex; i < source.length; i++) {
    if (source[i] === GROUP_OPEN) depth += 1;
    else if (source[i] === GROUP_CLOSE) {
      depth -= 1;
      if (depth === 0) {
        return { content: source.slice(openIndex + 1, i), end: i + 1 };
      }
    }
  }
  return null;
}

/**
 * تبدیل متن ذخیره‌شده به گره‌های نمایشی (متن ساده + کسر تودرتو).
 */
export function parseMathNodes(input: string | null | undefined) {
  const source = normalizeLegacyMath(String(input ?? ""));
  const nodes: MathDisplayNode[] = [];
  let buffer = "";
  let i = 0;

  while (i < source.length) {
    if (source.startsWith(FRACTION_PREFIX, i)) {
      let cursor = i + FRACTION_PREFIX.length;
      const numerator = readGroup(source, cursor);
      if (numerator) {
        cursor = numerator.end;
        const denominator = readGroup(source, cursor);
        if (denominator) {
          cursor = denominator.end;
          if (source[cursor] === GROUP_CLOSE) {
            if (buffer) {
              nodes.push({ type: "text", value: buffer });
              buffer = "";
            }
            nodes.push({
              type: "fraction",
              numerator: parseMathNodes(numerator.content),
              denominator: parseMathNodes(denominator.content),
            });
            i = cursor + 1;
            continue;
          }
        }
      }
    }

    buffer += source[i];
    i += 1;
  }

  if (buffer) nodes.push({ type: "text", value: buffer });
  return nodes;
}

function serializeNodes(nodes: MathDisplayNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return node.value;
      return `(${serializeNodes(node.numerator)})/(${serializeNodes(node.denominator)})`;
    })
    .join("");
}

/**
 * تبدیل متن حاوی نشانه کسر به متن ساده و قابل ویرایش در فرم‌ها.
 */
export function mathTextToPlain(input: string | null | undefined) {
  return serializeNodes(parseMathNodes(input));
}

// نویسه‌هایی که بخشی از یک عبارت ریاضی/لاتین محسوب می‌شوند
const MATH_RUN_RE =
  /[0-9\u06F0-\u06F9\u0660-\u0669A-Za-z\u0370-\u03FF\u00BC-\u00BE\u2150-\u215F%٪°√×÷·±∓≤≥≠≈≡∞∠△∥⊥→←⇒⇐↷✓✗□■⁄\u2044−+\-=<>*/()[\]{}^|.,:; \u00a0]+/g;

// یک رشته فقط وقتی جدا می‌شود که حداقل یک نویسه معنادار داشته باشد
const MEANINGFUL_RE =
  /[0-9\u06F0-\u06F9\u0660-\u0669A-Za-z\u0370-\u03FF\u00BC-\u00BE\u2150-\u215F%٪°√×÷·±∓≤≥≠≈≡∞∠△∥⊥→←⇒⇐↷✓✗□■⁄\u2044+\-=<>*/^|]/;

const EDGE_PUNCTUATION_RE =
  /^[\s.,:;()\[\]\u00a0]+|[\s.,:;()\[\]\u00a0]+$/g;

/**
 * هر قطعه ریاضی/لاتین را داخل LTR Isolate قرار می‌دهد تا در متن فارسی
 * ترتیب چپ‌به‌راست خودش را حفظ کند.
 */
export function isolateMathRuns(input: string) {
  if (!input) return input;

  return input.replace(MATH_RUN_RE, (run) => {
    if (!MEANINGFUL_RE.test(run)) return run;

    const core = run.replace(EDGE_PUNCTUATION_RE, "");
    if (!core || !MEANINGFUL_RE.test(core)) return run;

    const coreStart = run.indexOf(core);
    const before = run.slice(0, coreStart);
    const after = run.slice(coreStart + core.length);

    return `${before}${LRI}${core}${PDI}${after}`;
  });
}

export type MathTextSegment =
  | { type: "text"; value: string }
  | { type: "math"; value: string };

/**
 * تقسیم متن به قطعات فارسی و قطعات ریاضی/لاتین. برای گروه‌بندی یک عبارت
 * ریاضی چندتکه (مثل «کسر + کسر = عدد») در یک ایزوله واحد استفاده می‌شود.
 */
export function splitMathRuns(input: string): MathTextSegment[] {
  if (!input) return [];

  const segments: MathTextSegment[] = [];
  const re = new RegExp(MATH_RUN_RE.source, "g");
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(input))) {
    const run = m[0];
    if (!MEANINGFUL_RE.test(run)) continue;

    const core = run.replace(EDGE_PUNCTUATION_RE, "");
    if (!core || !MEANINGFUL_RE.test(core)) continue;

    const coreStartInRun = run.indexOf(core);
    const coreStart = m.index + coreStartInRun;
    const coreEnd = coreStart + core.length;

    if (coreStart > lastIndex) {
      segments.push({ type: "text", value: input.slice(lastIndex, coreStart) });
    }
    segments.push({ type: "math", value: core });
    lastIndex = coreEnd;
  }

  if (lastIndex < input.length) {
    segments.push({ type: "text", value: input.slice(lastIndex) });
  }

  return segments;
}
