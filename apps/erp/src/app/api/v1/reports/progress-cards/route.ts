import { fail, ok } from "@/lib/http";
import { assertStaff, principalFromRequest } from "@/lib/principal";
import { loadProgressCards } from "@/lib/reports/progress-card-load";

/** Staff GET used by PerformanceReportPage via apiGet("/v1/reports/progress-cards"). The [key] report route stays a table runner and does not build board cards. */
export async function GET(request: Request) {
  try {
    const user = await principalFromRequest(request);
    assertStaff(user);
    const params = new URL(request.url).searchParams;
    return ok(
      await loadProgressCards(user.campusId, {
        className: params.get("className") || "",
        section: params.get("section") || "",
        academicYear: params.get("academicYear") || "",
        term: params.get("term") || "",
      }),
    );
  } catch (error) {
    return fail(error);
  }
}
