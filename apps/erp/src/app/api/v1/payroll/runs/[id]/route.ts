import { payrollRoute } from "@/lib/payroll/route";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const { id } = await context.params;
  return payrollRoute(request, "GET", ["runs", id]);
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  return payrollRoute(request, "DELETE", ["runs", id]);
}
