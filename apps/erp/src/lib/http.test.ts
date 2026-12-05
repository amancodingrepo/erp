import { describe, expect, it } from "vitest";
import { conflict, uniqueConstraintHits } from "./errors";
import { fail } from "./http";

describe("fail", () => {
  it("maps Prisma unique violations to 409 even without instanceof", async () => {
    const res = fail({ code: "P2002", meta: { target: ["admissionNo"] } });
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("conflict");
  });

  it("detects receiptNo unique collisions from Prisma meta", () => {
    expect(
      uniqueConstraintHits({ code: "P2002", meta: { target: ["receiptNo"] } }, "receiptNo"),
    ).toBe(true);
    expect(
      uniqueConstraintHits({ code: "P2002", meta: { target: ["idempotencyKey"] } }, "receiptNo"),
    ).toBe(false);
  });

  it("keeps HttpError conflict as 409", async () => {
    const res = fail(conflict("duplicate admissionNo"));
    expect(res.status).toBe(409);
  });

  it("maps a copied HttpError when instanceof fails across bundles", async () => {
    const res = fail({ name: "HttpError", status: 422, code: "unsupported_unicode", message: "Print the HTML preview instead." });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe("unsupported_unicode");
    expect(body.message).toBe("Print the HTML preview instead.");
  });

  it("maps a reconstructed error that kept status and code", async () => {
    const error = new Error("Print the HTML preview instead.");
    Object.assign(error, { status: 422, code: "unsupported_unicode" });
    const res = fail(error);
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe("unsupported_unicode");
    expect(body.message).toBe("Print the HTML preview instead.");
  });

  it("maps a bundled HttpError whose name property stays Error", async () => {
    class HttpError extends Error {
      status = 422;
      code = "unsupported_unicode";
      constructor() {
        super("Print the HTML preview instead.");
      }
    }
    const res = fail(new HttpError());
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("unsupported_unicode");
  });
});
