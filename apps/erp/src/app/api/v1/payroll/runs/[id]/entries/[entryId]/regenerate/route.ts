import { payrollRoute } from "@/lib/payroll/route";

type Context = { params: Promise<{ id: string; entryId: string }> };

export async function POST(request: Request, context: Context) {
  const { id, entryId } = await context.params;
  return payrollRoute(request, "POST", ["runs", id, "entries", entryId, "regenerate"]);
}
