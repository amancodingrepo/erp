/** What the platform charges an organisation. Stored as a setting on each of its campuses. */

import { validationError } from "@/lib/errors";

export const ORG_BILLING_KEY = "org.billing";
export const BILLING_CYCLES = ["monthly", "quarterly", "half-yearly", "yearly"] as const;
export const BILLING_PAYMENTS = ["none", "advance", "full"] as const;
const MAX_RATE = 1_000_000;
const MAX_ADVANCE = 1_000_000_000;

export type BillingCycle = (typeof BILLING_CYCLES)[number];
export type BillingPayment = (typeof BILLING_PAYMENTS)[number];

export type OrgBilling = {
  ratePerStudent: number;
  cycle: BillingCycle;
  renewsOn: string;
  payment: BillingPayment;
  advanceAmount: number;
};

/** A plain number or numeric string with at most 2 decimals, inside the range. */
function amount(value: unknown, max: number) {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+(\.\d+)?$/.test(value.trim())
        ? Number(value)
        : NaN;
  if (!Number.isFinite(number) || number < 0 || number > max) return null;
  return Math.round(number * 100) / 100 === number ? number : null;
}

function calendarDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === value ? value : null;
}

export function requireOrgBilling(value: unknown): OrgBilling {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw validationError({ billing: "required" });
  }
  const row = value as Record<string, unknown>;
  const fields: Record<string, string> = {};
  const ratePerStudent = amount(row.ratePerStudent, MAX_RATE);
  if (ratePerStudent == null) fields.ratePerStudent = "enter 0 to 1000000 with up to 2 decimals";
  const cycle = BILLING_CYCLES.find((item) => item === row.cycle);
  if (!cycle) fields.cycle = "choose monthly, quarterly, half-yearly or yearly";
  const renewsOn = calendarDate(row.renewsOn);
  if (!renewsOn) fields.renewsOn = "enter a real date as YYYY-MM-DD";
  const payment = BILLING_PAYMENTS.find((item) => item === row.payment);
  if (!payment) fields.payment = "choose none, advance or full";
  let advanceAmount = 0;
  if (payment === "advance") {
    const advance = amount(row.advanceAmount, MAX_ADVANCE);
    if (advance == null || advance <= 0) fields.advanceAmount = "enter the advance received";
    else advanceAmount = advance;
  }
  if (Object.keys(fields).length) throw validationError(fields);
  return {
    ratePerStudent: ratePerStudent!,
    cycle: cycle!,
    renewsOn: renewsOn!,
    payment: payment!,
    advanceAmount,
  };
}

/** For reads: a missing or damaged setting means billing is not set. */
export function parseOrgBilling(value: unknown): OrgBilling | null {
  try {
    return requireOrgBilling(value);
  } catch {
    return null;
  }
}
