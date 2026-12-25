// What the platform charges a school: renewal dates, how close the payment is, and the bill.
// Pure functions, so node:test can run them.

import { formatMoney } from "../../school-locale.js";

export const CYCLES = [
  ["monthly", "Monthly", "month"],
  ["quarterly", "Every 3 months", "quarter"],
  ["half-yearly", "Every 6 months", "half year"],
  ["yearly", "Yearly", "year"],
];

const CYCLE_MONTHS = { monthly: 1, quarterly: 3, "half-yearly": 6, yearly: 12 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const INDIA_OFFSET = 5.5 * HOUR;

export const cyclePer = (cycle) => CYCLES.find(([id]) => id === cycle)?.[2] || "year";

/** One cycle later, clamped to the end of the month: 31 Jan monthly gives 28 Feb. */
export function nextRenewal(dateString, cycle) {
  const [year, month, day] = String(dateString).split("-").map(Number);
  const target = month - 1 + (CYCLE_MONTHS[cycle] || 12);
  const last = new Date(Date.UTC(year, target + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, target, Math.min(day, last))).toISOString().slice(0, 10);
}

export function todayInIndia(now = Date.now()) {
  return new Date(Number(now) + INDIA_OFFSET).toISOString().slice(0, 10);
}

/** The payment is due by the end of renewsOn in India. Only a new date clears an overdue school. */
export function billingState(billing, now = Date.now()) {
  const deadline = billing ? Date.parse(billing.renewsOn + "T23:59:59.999+05:30") : NaN;
  if (Number.isNaN(deadline)) return { tone: "unset", msLeft: null, label: "No charge set" };
  const msLeft = deadline - Number(now);
  if (msLeft < 0) {
    const days = Math.max(1, Math.ceil(-msLeft / DAY));
    return { tone: "overdue", msLeft, label: `Overdue ${days} ${days === 1 ? "day" : "days"}` };
  }
  if (msLeft <= (billing.cycle === "monthly" ? 7 : 15) * DAY) {
    const label = msLeft < HOUR
      ? `${Math.max(1, Math.floor(msLeft / MINUTE))} min left`
      : msLeft < 2 * DAY
        ? `${Math.floor(msLeft / HOUR)}h left`
        : `${Math.floor(msLeft / DAY)} days left`;
    return { tone: "soon", msLeft, label };
  }
  const [year, month, day] = billing.renewsOn.split("-").map(Number);
  return { tone: "ok", msLeft, label: `Renews ${day} ${MONTHS[month - 1]} ${year}` };
}

/** Whole amounts stay short; fractions always show two digits: 50, 120.50. */
export const billingMoney = (value) => formatMoney(value, Number.isInteger(Number(value)) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const money = (value) => Math.round(value * 100) / 100;

export function billFor(billing, students) {
  const total = money((billing?.ratePerStudent || 0) * (students || 0));
  if (billing?.payment === "full") return { total, received: total, balance: 0 };
  const received = billing?.payment === "advance" ? billing.advanceAmount || 0 : 0;
  return { total, received, balance: money(Math.max(0, total - received)) };
}

export function studentsIn(org, campus) {
  const branch = (org.branches || []).find((row) => row.id === campus.id);
  return branch?.studentCount ?? campus.studentCount ?? 0;
}

export const orgStudents = (org) => (org.campuses || []).reduce((sum, campus) => sum + studentsIn(org, campus), 0);
export const orgUsers = (org) => (org.campuses || []).reduce((sum, campus) => sum + (campus.userCount ?? 0), 0);
export const isMainOrg = (org) => org.code === "MAIN" || (org.campuses || []).some((campus) => campus.code === "MAIN");

/** Form values for the billing fields. Without saved billing the date follows the cycle. */
export function billingForm(billing, now = Date.now()) {
  if (billing) {
    return {
      rate: String(billing.ratePerStudent),
      cycle: billing.cycle,
      payment: billing.payment,
      advance: billing.payment === "advance" ? String(billing.advanceAmount) : "",
      renewsOn: billing.renewsOn,
      dateEdited: true,
    };
  }
  return { rate: "", cycle: "yearly", payment: "none", advance: "", renewsOn: nextRenewal(todayInIndia(now), "yearly"), dateEdited: false };
}

export function billingPayload(form) {
  return {
    ratePerStudent: Number(form.rate),
    cycle: form.cycle,
    renewsOn: form.renewsOn,
    payment: form.payment,
    advanceAmount: form.payment === "advance" ? Number(form.advance) : 0,
  };
}
