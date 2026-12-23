import { NextResponse } from "next/server";
import { fail } from "@/lib/http";
import { parseReportFilters, pdfFilename, reportPdfDocument, runPresentedReport, toPdf } from "@/lib/reports";
import { requireReport } from "@/lib/reports/access";

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const { key } = await context.params;
    const user = await requireReport(request, key);
    const params = new URL(request.url).searchParams;
    const filters = parseReportFilters({
      classId: params.get("classId") ?? params.get("class_id"),
      sectionId: params.get("sectionId") ?? params.get("section_id"),
      from: params.get("from"),
      to: params.get("to"),
      feeGroupId: params.get("feeGroupId") ?? params.get("fee_group_id"),
      category: params.get("category"),
    });
    const report = await runPresentedReport(key, user.campusId, filters);
    const doc = await reportPdfDocument({
      campusId: user.campusId,
      userId: user.id,
      title: report.title,
      filters,
    });
    const body = toPdf(report, doc);
    return new NextResponse(Buffer.from(body), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${pdfFilename(key)}"`,
      },
    });
  } catch (error) {
    return fail(error);
  }
}
