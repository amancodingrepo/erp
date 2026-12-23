import { NextResponse } from "next/server";
import { fail } from "@/lib/http";
import { parseReportFilters, runPresentedReport, toXlsx, xlsxFilename } from "@/lib/reports";
import { requireReport } from "@/lib/reports/access";

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const { key } = await context.params;
    const user = await requireReport(request, key);
    const params = new URL(request.url).searchParams;
    const report = await runPresentedReport(key, user.campusId, parseReportFilters({
      classId: params.get("classId") ?? params.get("class_id"),
      sectionId: params.get("sectionId") ?? params.get("section_id"),
      from: params.get("from"),
      to: params.get("to"),
      feeGroupId: params.get("feeGroupId") ?? params.get("fee_group_id"),
      category: params.get("category"),
    }));
    const body = toXlsx(report);
    return new NextResponse(Buffer.from(body), {
      headers: {
        "content-type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${xlsxFilename(key)}"`,
      },
    });
  } catch (error) {
    return fail(error);
  }
}
