import { NextRequest, NextResponse } from "next/server";
import { getFinanceData } from "@/actions/financialActions";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const res = await getFinanceData({
      academicYearId: body.academicYearId,
      payeId: body.payeId,
      klassId: body.klassId,
    });

    if (res.status === "error") {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    return NextResponse.json({
      data: res.data,
      meta: res.meta,
    });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json(
      { error: e.message || "خطا در دریافت داده" },
      { status: 500 },
    );
  }
}
