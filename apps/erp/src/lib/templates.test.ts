import { describe, expect, it } from "vitest";
import { studentCertificateVars } from "./services/print-docs";
import { renderTemplate } from "./templates";

describe("message templates", () => {
  it("replaces placeholders and blanks missing keys", () => {
    expect(
      renderTemplate("Dear {{ name }}, balance {{ balance }}", {
        name: "Anika",
        balance: "1200.00",
      }),
    ).toBe("Dear Anika, balance 1200.00");
    expect(renderTemplate("Hi {{ missing }}", {})).toBe("Hi ");
  });

  it("fills a certificate from the student row and leaves an omitted field blank", () => {
    const vars = studentCertificateVars({
      name: "Ada",
      admissionNo: "12",
      className: "V",
      section: "A",
      campus: "North",
      category: "ST",
    });
    expect(renderTemplate("Category {{category}}. Father {{father}}.", vars)).toBe("Category ST. Father .");
    expect(vars.rte).toBe("no");
  });
});
