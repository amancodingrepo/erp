import { payrollRoute } from "@/lib/payroll/route";

export function POST(request: Request) {
  return payrollRoute(request, "POST", ["runs", "preview"]);
}
