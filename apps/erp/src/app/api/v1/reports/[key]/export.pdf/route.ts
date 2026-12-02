import { NextResponse } from "next/server";
import { fail } from "@/lib/http";
import { assertStaff, principalFromRequest } from "@/lib/principal";
import { parseReportFilters, pdfFilename, reportPdfDocument, runPresentedReport, toPdf } from "@/lib/reports";

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const user = await principalFromRequest(request);
    assertStaff(user);
    const { key } = await context.params;
    const params = new URL(request.url).searchParams;
    const filters = parseReportFilters({
      classId: params.get("classId"),
      sectionId: params.get("sectionId"),
      from: params.get("from"),
      to: params.get("to"),
      feeGroupId: params.get("feeGroupId"),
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
