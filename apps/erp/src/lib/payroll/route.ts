import { NextResponse } from "next/server";
import { created, fail, ok, readJson } from "@/lib/http";
import { requireApiPermission } from "@/lib/principal";
import { renderPayslipHttp } from "@/lib/payroll/payslip-http";
import { dispatchPayroll } from "@/lib/services/payroll-records";
import { dispatchSlice4, isPayrollFile } from "@/lib/services/payroll-slice4";

function payslipRead(method: string, parts: string[]) {
  if (method !== "GET" && method !== "HEAD") return false;
  const root = parts[0];
  return root === "payslips" || root === "payslip-print" || root === "payslip-register";
}

export async function payrollRoute(request: Request, method: string, parts: string[]) {
  try {
    const write = method !== "GET" && method !== "HEAD";
    const user = await requireApiPermission(request, "fees", "master", write ? "edit" : "view");
    if (payslipRead(method, parts)) return renderPayslipHttp(user.campusId, parts, new URL(request.url));
    const body = method === "POST" || method === "PUT" || method === "PATCH"
      ? await readJson<Record<string, unknown>>(request)
      : {};
    const url = new URL(request.url);
    const slice = await dispatchSlice4(user.campusId, method, parts, body, url);
    if (isPayrollFile(slice)) {
      return new NextResponse(Buffer.from(slice.file), {
        headers: {
          "content-type": slice.contentType,
          "content-disposition": `attachment; filename="${slice.filename}"`,
        },
      });
    }
    if (slice !== null) return write ? created({ data: slice }) : ok({ data: slice });
    const data = await dispatchPayroll(user.campusId, method, parts, body, url);
    return write ? created({ data }) : ok({ data });
  } catch (error) {
    return fail(error);
  }
}
