import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hasFeaturePermission } from "./accessCatalog.js";
import { schoolCalendarHolidays } from "./libraryFinalCore.js";
import { dispatchMessages, testMessageGateway } from "./libraryFinalProviders.js";
import { assertLibraryOrigin } from "./libraryOrigin.js";

const repo = resolve(__dirname, "../../../../../");
const read = (path: string) => readFileSync(resolve(repo, path), "utf8");

describe("library host integration", () => {
  it("keeps the migration on Campus text ids without source tenancy", () => {
    const sql = read("apps/erp/prisma/migrations/20261210120000_library_management/migration.sql");
    expect(sql).not.toMatch(/REFERENCES public\.schools/i);
    expect(sql).not.toMatch(/PARTITION BY/i);
    expect(sql).not.toMatch(/ROW LEVEL SECURITY/i);
    expect(sql).not.toMatch(/access_roles/i);
    expect(sql).not.toMatch(/platform_module_policies/i);
    expect(sql).not.toMatch(/school_id uuid/i);
    expect(sql).toContain('REFERENCES "Campus"(id)');
    expect(sql).toContain("library_role_grants");
    expect(sql).not.toMatch(/ON DELETE CASCADE,\s*\)/);
  });

  it("does not query the source school tables from the vendored engine", () => {
    const engine = [
      "libraryFinalAccess.js", "libraryFinalBackup.js", "libraryFinalCore.js", "libraryFinalProviders.js",
      "libraryFinalRoutes.js", "libraryFinalTransfer.js", "libraryRoutes.js", "librarySmart.js",
    ].map((name) => read(`apps/erp/src/lib/library-engine/${name}`)).join("\n");
    for (const token of ["public.schools", "public.students", "public.people", "public.academic_years", "public.school_events", "public.school_branding_assets", "public.school_storage_tables", "public.access_roles", "PARTITION BY", "ROW LEVEL SECURITY"]) {
      expect(engine).not.toContain(token);
    }
    expect(engine).toContain('"Student"');
    expect(engine).toContain('"Staff"');
    expect(engine).toContain('"Campus"');
  });

  it("mounts Library Management and the library.html build input", () => {
    expect(read("apps/school-world/src/navigation.js")).toContain('"Library Management"');
    expect(read("apps/school-world/vite.config.js")).toContain("library.html");
    expect(read("apps/school-world/library.html")).toContain("./src/pages/Library/main.tsx");
    expect(read("apps/school-world/src/api.js")).toContain("export function setWorkspaceSchool");
    const route = read("apps/erp/src/app/api/library/[[...slug]]/route.ts");
    expect(route).not.toContain("X-Workspace-School");
    expect(route).toContain("principal.campusId");
  });

  it("fails closed for reminders and ignores the school calendar table", async () => {
    await expect(dispatchMessages()).rejects.toMatchObject({ status: 409, message: expect.stringContaining("No reminder was sent") });
    await expect(testMessageGateway()).rejects.toMatchObject({ status: 409 });
    const query = () => { throw new Error("school calendar must not be queried"); };
    await expect(schoolCalendarHolidays({ query }, "campus")).resolves.toEqual([]);
  });

  it("allows the Vite dev origin and staff library edit without delete", () => {
    const ok = { get: (name: string) => name === "Host" ? "127.0.0.1:3010" : "http://127.0.0.1:5173" };
    expect(() => assertLibraryOrigin(ok)).not.toThrow();
    const cross = { get: (name: string) => name === "Host" ? "erp.example" : "https://evil.example" };
    expect(() => assertLibraryOrigin(cross)).toThrow(/Same-origin/);
    expect(hasFeaturePermission({ allowAll: false, library: { view: true, create: true, edit: true, delete: false } }, "library.fine-waiver", "edit")).toBe(true);
    expect(hasFeaturePermission({ allowAll: false, library: { view: true, create: true, edit: true, delete: false } }, "library", "delete")).toBe(false);
    expect(hasFeaturePermission(undefined, "library", "view")).toBe(false);
  });
});
