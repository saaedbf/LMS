import { Fragment, type ReactNode } from "react";
import {
  isolateMathRuns,
  parseMathNodes,
  type MathDisplayNode,
} from "@/lib/questionBank/formatMathText";

function renderNodes(nodes: MathDisplayNode[]): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === "text") {
      return <Fragment key={index}>{isolateMathRuns(node.value)}</Fragment>;
    }

    return (
      <span
        key={index}
        dir="ltr"
        className="mx-[0.15em] inline-flex flex-col items-center justify-center align-middle text-[0.92em] leading-[1.15]"
      >
        <span className="whitespace-nowrap px-[0.25em]">
          {renderNodes(node.numerator)}
        </span>
        <span className="my-[0.12em] h-px w-full bg-current" />
        <span className="whitespace-nowrap px-[0.25em]">
          {renderNodes(node.denominator)}
        </span>
      </span>
    );
  });
}

/**
 * نمایش متن ریاضی با کسرهای واقعی (صورت بالای خط، مخرج پایین) و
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
  return <span className={className}>{renderNodes(parseMathNodes(value))}</span>;
}
