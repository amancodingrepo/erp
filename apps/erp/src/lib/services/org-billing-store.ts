import { prisma } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { ORG_BILLING_KEY, type OrgBilling } from "@/lib/services/org-billing";

export async function saveOrgBilling(orgId: string, billing: OrgBilling) {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: { campuses: { select: { id: true } } },
  });
  if (!org) throw notFound("org");
  if (!org.campuses.length) throw conflict("organisation has no campus");
  await prisma.$transaction(
    org.campuses.map((campus) =>
      prisma.setting.upsert({
        where: { campusId_key: { campusId: campus.id, key: ORG_BILLING_KEY } },
        update: { value: { ...billing } },
        create: { campusId: campus.id, key: ORG_BILLING_KEY, value: { ...billing } },
      }),
    ),
  );
  return { orgId: org.id, billing };
}
