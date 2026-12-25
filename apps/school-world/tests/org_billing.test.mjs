import assert from "node:assert/strict";
import test from "node:test";
import {
  billFor, billingForm, billingPayload, billingState, nextRenewal, todayInIndia,
} from "../src/pages/SuperAdmin/org-billing.js";

const billing = (renewsOn, cycle = "yearly", extra = {}) => ({ ratePerStudent: 50, cycle, renewsOn, payment: "none", advanceAmount: 0, ...extra });
const at = (text) => Date.parse(text);

test("the next renewal clamps to the end of the month", () => {
  assert.equal(nextRenewal("2027-01-31", "monthly"), "2027-02-28");
  assert.equal(nextRenewal("2028-01-31", "monthly"), "2028-02-29");
  assert.equal(nextRenewal("2027-11-30", "quarterly"), "2028-02-29");
  assert.equal(nextRenewal("2027-08-31", "half-yearly"), "2028-02-29");
  assert.equal(nextRenewal("2028-02-29", "yearly"), "2029-02-28");
  assert.equal(nextRenewal("2027-12-15", "monthly"), "2028-01-15");
});

test("today is the calendar day in India", () => {
  assert.equal(todayInIndia(at("2027-03-13T18:29:00Z")), "2027-03-13");
  assert.equal(todayInIndia(new Date("2027-03-13T18:31:00Z")), "2027-03-14");
});

test("the deadline is the end of the renewal date in India", () => {
  const due = billing("2027-03-14");
  assert.equal(billingState(null).tone, "unset");
  assert.equal(billingState(null).label, "No charge set");
  assert.deepEqual([billingState(due, at("2027-01-01T00:00:00Z")).tone, billingState(due, at("2027-01-01T00:00:00Z")).label], ["ok", "Renews 14 Mar 2027"]);
  assert.equal(billingState(due, at("2027-03-02T12:00:00+05:30")).label, "12 days left");
  assert.equal(billingState(due, at("2027-03-13T17:00:00+05:30")).label, "30h left");
  assert.equal(billingState(due, at("2027-03-14T23:15:00+05:30")).label, "44 min left");
  assert.equal(billingState(due, at("2027-03-14T23:59:00+05:30")).tone, "soon");
  assert.equal(billingState(due, at("2027-03-15T00:00:00+05:30")).label, "Overdue 1 day");
  assert.equal(billingState(due, at("2027-03-20T12:00:00+05:30")).label, "Overdue 6 days");
});

test("soon starts 15 days out, or 7 for monthly, and payment does not clear overdue", () => {
  const now = at("2027-03-04T12:00:00+05:30");
  assert.equal(billingState(billing("2027-03-14"), now).tone, "soon");
  assert.equal(billingState(billing("2027-03-14", "monthly"), now).tone, "ok");
  assert.equal(billingState(billing("2027-03-10", "monthly"), now).tone, "soon");
  assert.equal(billingState(billing("2027-03-01", "yearly", { payment: "full" }), now).tone, "overdue");
});

test("the bill follows the payment state", () => {
  assert.deepEqual(billFor(billing("2027-03-14"), 43), { total: 2150, received: 0, balance: 2150 });
  assert.deepEqual(billFor(billing("2027-03-14", "yearly", { payment: "full" }), 43), { total: 2150, received: 2150, balance: 0 });
  assert.deepEqual(billFor(billing("2027-03-14", "yearly", { payment: "advance", advanceAmount: 1000 }), 43), { total: 2150, received: 1000, balance: 1150 });
  assert.equal(billFor(billing("2027-03-14", "yearly", { payment: "advance", advanceAmount: 9000 }), 43).balance, 0);
  assert.equal(billFor(billing("2027-03-14", "yearly", { ratePerStudent: 0.1 }), 3).total, 0.3);
});

test("a new form is yearly, unpaid and empty, and the payload is numbers", () => {
  const form = billingForm(null, at("2027-03-14T12:00:00+05:30"));
  assert.deepEqual([form.rate, form.cycle, form.payment, form.renewsOn, form.dateEdited], ["", "yearly", "none", "2028-03-14", false]);
  assert.deepEqual(billingPayload({ ...form, rate: "50", advance: "20" }), { ratePerStudent: 50, cycle: "yearly", renewsOn: "2028-03-14", payment: "none", advanceAmount: 0 });
});
