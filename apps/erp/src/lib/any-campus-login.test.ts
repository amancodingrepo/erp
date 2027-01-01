import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  users: [] as Array<{
    id: string;
    campusId: string;
    passwordHash: string;
    roles: Array<{ role: { name: string } }>;
  }>,
  settings: [] as Array<{ campusId: string; value: unknown }>,
  updated: [] as string[],
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findMany: async () => mocks.users,
      update: async (args: { where: { id: string } }) => {
        mocks.updated.push(args.where.id);
        return {};
      },
      findUnique: async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        isActive: true,
        campusId: mocks.users.find((row) => row.id === where.id)?.campusId ?? "campus-demo",
        campus: { isActive: true },
        actorType: "STAFF",
        roles: [],
        student: null,
        guardian: null,
      }),
    },
    setting: { findMany: async () => mocks.settings },
  },
}));

vi.mock("@/lib/password", () => ({
  verifyPassword: async (password: string, hash: string) => password === hash,
  hashPassword: async (password: string) => password,
  passwordNeedsRehash: () => false,
}));

describe("authenticateAnyCampus", () => {
  beforeEach(() => {
    mocks.users = [];
    mocks.settings = [];
    mocks.updated = [];
  });

  it("signs in the campus whose password matches, even when the username is Principal", async () => {
    mocks.users = [
      { id: "main", campusId: "campus-main", passwordHash: "other-secret", roles: [] },
      { id: "demo", campusId: "campus-demo", passwordHash: "Principal@5e244d31", roles: [] },
    ];
    const { authenticateAnyCampus } = await import("./principal");
    const principal = await authenticateAnyCampus({
      username: "Principal",
      password: "Principal@5e244d31",
      portal: "staff",
    });
    expect(principal.id).toBe("demo");
    expect(principal.campusId).toBe("campus-demo");
    expect(mocks.updated).toEqual(["demo"]);
  });

  it("refuses a password that matches two schools", async () => {
    mocks.users = [
      { id: "a", campusId: "campus-a", passwordHash: "same-secret", roles: [] },
      { id: "b", campusId: "campus-b", passwordHash: "same-secret", roles: [] },
    ];
    const { authenticateAnyCampus } = await import("./principal");
    await expect(
      authenticateAnyCampus({ username: "principal", password: "same-secret", portal: "staff" }),
    ).rejects.toMatchObject({ code: "ambiguous_login" });
  });

  it("skips an archived school", async () => {
    mocks.users = [
      { id: "old", campusId: "campus-old", passwordHash: "Principal@5e244d31", roles: [] },
    ];
    mocks.settings = [{ campusId: "campus-old", value: { archived: true } }];
    const { authenticateAnyCampus } = await import("./principal");
    await expect(
      authenticateAnyCampus({ username: "principal", password: "Principal@5e244d31", portal: "staff" }),
    ).rejects.toMatchObject({ status: 401 });
  });
});
