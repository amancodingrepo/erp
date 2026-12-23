import { afterEach, describe, expect, it } from "vitest";
import {
  cashfreeOrderRequest,
  cashfreeOrderUrl,
  issueProviderOrder,
  parseCashfreeOrder,
  parseRazorpayOrder,
  razorpayOrderRequest,
} from "./gateway-provider-order";

/**
 * Called by npm run test:unit. No other test file parses provider order bodies.
 * issueProviderOrder is what createFeeOrder, createStoreCheckout, and
 * createApplicationOrder call. These cases keep GATEWAY_LIVE off so they
 * never hit Razorpay or Cashfree. The user asked for store checkout that
 * stays local until that flag is set.
 */

const previous = {
  GATEWAY_LIVE: process.env.GATEWAY_LIVE,
  CASHFREE_ENV: process.env.CASHFREE_ENV,
};

afterEach(() => {
  if (previous.GATEWAY_LIVE === undefined) delete process.env.GATEWAY_LIVE;
  else process.env.GATEWAY_LIVE = previous.GATEWAY_LIVE;
  if (previous.CASHFREE_ENV === undefined) delete process.env.CASHFREE_ENV;
  else process.env.CASHFREE_ENV = previous.CASHFREE_ENV;
});

describe("provider order parsing", () => {
  it("accepts a Razorpay order id and rejects anything else", () => {
    expect(parseRazorpayOrder({ id: "order_abc" })).toEqual({ id: "order_abc" });
    expect(parseRazorpayOrder({ id: "pay_abc" })).toBeNull();
    expect(parseRazorpayOrder(null)).toBeNull();
  });

  it("needs both Cashfree ids", () => {
    expect(parseCashfreeOrder({ order_id: "cf_1", payment_session_id: "session_1" })).toEqual({
      orderId: "cf_1",
      paymentSessionId: "session_1",
    });
    expect(parseCashfreeOrder({ order_id: "cf_1" })).toBeNull();
  });

  it("builds the provider request bodies", () => {
    process.env.CASHFREE_ENV = "sandbox";
    expect(cashfreeOrderUrl()).toBe("https://sandbox.cashfree.com/pg/orders");
    const receipt = "r".repeat(50);
    expect(razorpayOrderRequest({ amountPaise: 2500, currency: "INR", receipt }).body.receipt).toHaveLength(40);
    expect(razorpayOrderRequest({ amountPaise: 2500, currency: "INR", receipt }).body.amount).toBe(2500);
    expect(cashfreeOrderRequest({ amountRupees: 25, currency: "INR", orderId: "cf_1" }).url).toContain("sandbox");
  });

  it("returns a local id when live checkout is off", async () => {
    delete process.env.GATEWAY_LIVE;
    const issued = await issueProviderOrder({
      provider: "razorpay",
      keyId: "",
      keySecret: "",
      amountPaise: 100,
      amountRupees: 1,
      receipt: "receipt-1",
    });
    expect(issued.live).toBe(false);
    expect(issued.providerOrderId.startsWith("order_")).toBe(true);
    expect(issued.paymentSessionId).toBe("");
    expect(issued.mode).toBe("production");
  });
});
