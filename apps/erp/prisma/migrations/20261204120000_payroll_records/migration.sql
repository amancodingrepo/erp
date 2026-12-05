ALTER TABLE "PayrollRun" ADD COLUMN "sourceHash" TEXT;

CREATE TABLE "StaffBank" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "bankName" TEXT,
    "ifsc" TEXT,
    "accountNumber" TEXT,
    "accountHolder" TEXT,
    "accountType" TEXT,
    "upiId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StaffBank_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollPolicy" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "fyStartYear" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "currency" TEXT,
    "effectiveFrom" DATE,
    "document" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "bonusSchedule" JSONB,
    "gratuitySchedule" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayrollPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SalaryRevision" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "mode" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "lines" JSONB NOT NULL,
    "reason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SalaryRevision_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SalaryDay" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "paidDays" DECIMAL(12,2),
    "basis" TEXT,
    "fixedSalary" BOOLEAN,
    "overtimeHours" DECIMAL(12,2),
    "tdsAmount" DECIMAL(12,2),
    "reason" TEXT,
    CONSTRAINT "SalaryDay_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollEntry" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "gross" DECIMAL(12,2),
    "deductions" JSONB,
    "net" DECIMAL(12,2),
    "snapshot" JSONB,
    "downloadedAt" TIMESTAMP(3),
    "lockedAt" TIMESTAMP(3),
    CONSTRAINT "PayrollEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollPayment" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "runId" TEXT,
    "entryId" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" TEXT NOT NULL,
    "externalReference" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayrollPayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WageZone" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "WageZone_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WageSkill" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "WageSkill_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WageRate" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "zoneId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "amount" DECIMAL(12,2),
    CONSTRAINT "WageRate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffWageSkill" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    CONSTRAINT "StaffWageSkill_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeavePackage" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document" JSONB NOT NULL,
    CONSTRAINT "LeavePackage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffLeavePackage" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    CONSTRAINT "StaffLeavePackage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StaffBank_staffId_key" ON "StaffBank"("staffId");
CREATE UNIQUE INDEX "PayrollPolicy_campusId_fyStartYear_revision_key" ON "PayrollPolicy"("campusId", "fyStartYear", "revision");
CREATE INDEX "PayrollPolicy_campusId_title_idx" ON "PayrollPolicy"("campusId", "title");
CREATE INDEX "SalaryRevision_staffId_effectiveFrom_idx" ON "SalaryRevision"("staffId", "effectiveFrom");
CREATE UNIQUE INDEX "SalaryDay_staffId_year_month_key" ON "SalaryDay"("staffId", "year", "month");
CREATE UNIQUE INDEX "PayrollEntry_runId_staffId_key" ON "PayrollEntry"("runId", "staffId");
CREATE UNIQUE INDEX "WageZone_campusId_name_key" ON "WageZone"("campusId", "name");
CREATE UNIQUE INDEX "WageSkill_campusId_name_key" ON "WageSkill"("campusId", "name");
CREATE UNIQUE INDEX "WageRate_zoneId_skillId_effectiveFrom_key" ON "WageRate"("zoneId", "skillId", "effectiveFrom");
CREATE UNIQUE INDEX "StaffWageSkill_staffId_skillId_key" ON "StaffWageSkill"("staffId", "skillId");
CREATE UNIQUE INDEX "LeavePackage_campusId_name_key" ON "LeavePackage"("campusId", "name");
CREATE UNIQUE INDEX "StaffLeavePackage_staffId_packageId_key" ON "StaffLeavePackage"("staffId", "packageId");

ALTER TABLE "StaffBank" ADD CONSTRAINT "StaffBank_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffBank" ADD CONSTRAINT "StaffBank_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollPolicy" ADD CONSTRAINT "PayrollPolicy_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalaryRevision" ADD CONSTRAINT "SalaryRevision_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalaryDay" ADD CONSTRAINT "SalaryDay_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PayrollRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollPayment" ADD CONSTRAINT "PayrollPayment_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollPayment" ADD CONSTRAINT "PayrollPayment_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PayrollRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PayrollPayment" ADD CONSTRAINT "PayrollPayment_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "PayrollEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WageZone" ADD CONSTRAINT "WageZone_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WageSkill" ADD CONSTRAINT "WageSkill_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WageRate" ADD CONSTRAINT "WageRate_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WageRate" ADD CONSTRAINT "WageRate_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "WageZone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WageRate" ADD CONSTRAINT "WageRate_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "WageSkill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffWageSkill" ADD CONSTRAINT "StaffWageSkill_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffWageSkill" ADD CONSTRAINT "StaffWageSkill_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "WageSkill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeavePackage" ADD CONSTRAINT "LeavePackage_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffLeavePackage" ADD CONSTRAINT "StaffLeavePackage_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffLeavePackage" ADD CONSTRAINT "StaffLeavePackage_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "LeavePackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
