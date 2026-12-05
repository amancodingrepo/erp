import { NextResponse } from "next/server";
import { HttpError, prismaErrorCode } from "./errors";
import { ZodError } from "zod";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function created<T>(data: T) {
  return NextResponse.json(data, { status: 201 });
}

function asHttpError(error: unknown) {
  if (error instanceof HttpError) return error;
  if (!error || typeof error !== "object") return null;
  const row = error as { name?: unknown; status?: unknown; code?: unknown; message?: unknown; fields?: unknown; errors?: unknown; constructor?: { name?: string } };
  const named = row.name === "HttpError" || row.constructor?.name === "HttpError";
  const shaped = typeof row.status === "number" && row.status >= 400 && row.status <= 599 && typeof row.code === "string" && row.code.length > 0;
  if ((!named && !shaped) || typeof row.status !== "number" || typeof row.code !== "string") return null;
  return {
    status: row.status,
    code: row.code,
    message: typeof row.message === "string" ? row.message : row.code,
    fields: row.fields && typeof row.fields === "object" && !Array.isArray(row.fields) ? row.fields as Record<string, string> : undefined,
    errors: row.errors,
  };
}

export function fail(error: unknown) {
  const httpError = asHttpError(error);
  if (httpError) {
    return NextResponse.json(
      {
        error: httpError.code,
        message: httpError.message,
        ...(httpError.fields ? { fields: httpError.fields } : {}),
        ...(httpError.errors ? { errors: httpError.errors } : {}),
      },
      { status: httpError.status },
    );
  }
  if (prismaErrorCode(error) === "P2002") {
    return NextResponse.json(
      { error: "conflict", message: "duplicate" },
      { status: 409 },
    );
  }
  if (prismaErrorCode(error) === "P2025") {
    return NextResponse.json(
      { error: "not_found", message: "not found" },
      { status: 404 },
    );
  }
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "body";
      fields[key] = issue.message;
    }
    return NextResponse.json(
      { error: "validation_error", fields },
      { status: 422 },
    );
  }
  console.error(error);
  return NextResponse.json(
    { error: "internal_error" },
    { status: 500 },
  );
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(422, "validation_error", "invalid json");
  }
}
