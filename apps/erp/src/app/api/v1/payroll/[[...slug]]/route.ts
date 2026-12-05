import { payrollRoute } from "@/lib/payroll/route";

type Context = { params: Promise<{ slug?: string[] }> };

async function handle(request: Request, context: Context, method: string) {
  const { slug = [] } = await context.params;
  return payrollRoute(request, method, slug);
}

export const GET = (request: Request, context: Context) => handle(request, context, "GET");
export const POST = (request: Request, context: Context) => handle(request, context, "POST");
export const PUT = (request: Request, context: Context) => handle(request, context, "PUT");
export const PATCH = (request: Request, context: Context) => handle(request, context, "PATCH");
export const DELETE = (request: Request, context: Context) => handle(request, context, "DELETE");
