import { Fragment, type ReactNode } from "react";
import {
  isolateMathRuns,
  parseMathNodes,
  splitMathRuns,
  type MathDisplayNode,
} from "@/lib/questionBank/formatMathText";

function renderSubNodes(nodes: MathDisplayNode[]): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === "text") {
      return <Fragment key={index}>{isolateMathRuns(node.value)}</Fragment>;
    }

    return <Fragment key={index}>{renderFraction(node)}</Fragment>;
  });
}

function renderFraction(node: Extract<MathDisplayNode, { type: "fraction" }>) {
  return (
    <span
      dir="ltr"
      className="mx-[0.15em] inline-flex flex-col items-center justify-center align-middle text-[0.92em] leading-[1.15]"
    >
      <span className="whitespace-nowrap px-[0.25em]">
        {renderSubNodes(node.numerator)}
      </span>
      <span className="my-[0.12em] h-px w-full bg-current" />
      <span className="whitespace-nowrap px-[0.25em]">
        {renderSubNodes(node.denominator)}
      </span>
    </span>
  );
}

type TopLevelItem =
  | { kind: "text"; value: string; key: string }
  | { kind: "math"; value: string; key: string }
  | {
      kind: "fraction";
      node: Extract<MathDisplayNode, { type: "fraction" }>;
      key: string;
    };

function flattenNodes(nodes: MathDisplayNode[]): TopLevelItem[] {
  const items: TopLevelItem[] = [];
  let counter = 0;

  for (const node of nodes) {
    if (node.type === "fraction") {
      items.push({ kind: "fraction", node, key: `f${counter++}` });
      continue;
    }

    for (const segment of splitMathRuns(node.value)) {
      if (segment.type === "math") {
        items.push({ kind: "math", value: segment.value, key: `m${counter++}` });
      } else {
        items.push({ kind: "text", value: segment.value, key: `t${counter++}` });
      }
    }
  }

  return items;
}

function isMathItem(item: TopLevelItem) {
  return item.kind === "math" || item.kind === "fraction";
}

function isWhitespaceOnly(item: TopLevelItem) {
  return item.kind === "text" && /^\s*$/.test(item.value);
}

function renderMathItem(item: TopLevelItem, key: string): ReactNode {
  if (item.kind === "text") return item.value;
  if (item.kind === "math") return <Fragment key={key}>{item.value}</Fragment>;
  return <Fragment key={key}>{renderFraction(item.node)}</Fragment>;
}

/**
 * یک عبارت ریاضی چندتکه (مثل «کسر + کسر = عدد») را در یک ایزوله LTR واحد
 * قرار می‌دهد تا در پاراگراف فارسی ترتیب اجزای آن برعکس نشود.
 */
function renderTopLevelItems(items: TopLevelItem[]): ReactNode[] {
  const output: ReactNode[] = [];
  let i = 0;

  while (i < items.length) {
    const item = items[i];

    if (isMathItem(item)) {
      const mathNodes: ReactNode[] = [renderMathItem(item, item.key)];
      i += 1;

      while (i < items.length) {
        const next = items[i];
        if (isMathItem(next)) {
          mathNodes.push(renderMathItem(next, next.key));
          i += 1;
          continue;
        }

        if (isWhitespaceOnly(next)) {
          let j = i;
          while (j < items.length && isWhitespaceOnly(items[j])) j += 1;
          if (j < items.length && isMathItem(items[j])) {
            for (let k = i; k < j; k += 1) {
              const ws = items[k];
              if (ws.kind === "text") mathNodes.push(ws.value);
            }
            i = j;
            continue;
          }
        }

        break;
      }

      output.push(
        <span key={`math-${i}`} dir="ltr" className="math-ltr">
          {mathNodes}
        </span>,
      );
      continue;
    }

    if (item.kind === "text") {
      output.push(item.value);
    }
    i += 1;
  }

  return output;
}

/**
 * نمایش متن ریاضی با کسرهای واقعی (صورت بالا، مخرج پایین) و
 * حفظ ترتیب صحیح عبارت‌های لاتین/ریاضی در متن فارسی.
 */
export default function MathText({
  text,
  className,
}: {
  text?: string | null;
  className?: string;
}) {
  const value = typeof text === "string" ? text : "";
  if (!value) return null;
  const items = flattenNodes(parseMathNodes(value));
  return <span className={className}>{renderTopLevelItems(items)}</span>;
}
