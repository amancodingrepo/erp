import { payrollRoute } from "@/lib/payroll/route";

export function GET(request: Request) {
  return payrollRoute(request, "GET", ["runs", "scope"]);
}
