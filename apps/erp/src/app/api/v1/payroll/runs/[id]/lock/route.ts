import { payrollRoute } from "@/lib/payroll/route";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  return payrollRoute(request, "POST", ["runs", id, "lock"]);
}
