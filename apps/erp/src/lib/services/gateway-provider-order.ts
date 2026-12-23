import { randomBytes } from "crypto";

type GatewayProvider = "razorpay" | "cashfree";

/**
 * Called by createFeeOrder, createStoreCheckout, and createApplicationOrder in gateway.ts.
 * Unit-tested here. The parent Fees and Store screens open checkout only when live is true.
 * A local id is not a Razorpay or Cashfree order. GATEWAY_LIVE=1 is what places a real one.
 */

export type IssuedProviderOrder = {
  providerOrderId: string;
  live: boolean;
  paymentSessionId: string;
  mode: "sandbox" | "production";
};

export function liveGatewayEnabled() {
  return process.env.GATEWAY_LIVE === "1";
}

export function cashfreeOrderUrl() {
  return process.env.CASHFREE_ENV === "sandbox"
    ? "https://sandbox.cashfree.com/pg/orders"
    : "https://api.cashfree.com/pg/orders";
}

export function razorpayOrderRequest(input: {
  amountPaise: number;
  currency: string;
  receipt: string;
}) {
  return {
    url: "https://api.razorpay.com/v1/orders",
    body: {
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt.slice(0, 40),
    },
  };
}

export function cashfreeOrderRequest(input: {
  amountRupees: number;
  currency: string;
  orderId: string;
}) {
  return {
    url: cashfreeOrderUrl(),
    body: {
      order_id: input.orderId.slice(0, 45),
      order_amount: input.amountRupees,
      order_currency: input.currency,
    },
  };
}

export function parseRazorpayOrder(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const id = String((value as { id?: unknown }).id ?? "");
  return id.startsWith("order_") ? { id } : null;
}

export function parseCashfreeOrder(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const row = value as { order_id?: unknown; payment_session_id?: unknown };
  const orderId = String(row.order_id ?? "");
  const paymentSessionId = String(row.payment_session_id ?? "");
  if (!orderId || !paymentSessionId) return null;
  return { orderId, paymentSessionId };
}

function localOrder(): IssuedProviderOrder {
  return {
    providerOrderId: `order_${randomBytes(8).toString("hex")}`,
    live: false,
    paymentSessionId: "",
    mode: process.env.CASHFREE_ENV === "sandbox" ? "sandbox" : "production",
  };
}

export async function issueProviderOrder(input: {
  provider: GatewayProvider;
  keyId: string;
  keySecret: string;
  amountPaise: number;
  amountRupees: number;
  receipt: string;
  currency?: string;
}): Promise<IssuedProviderOrder> {
  if (!liveGatewayEnabled()) return localOrder();
  if (!input.keyId || !input.keySecret) {
    throw new Error("gateway keys missing");
  }
  const currency = input.currency ?? "INR";
  if (input.provider === "cashfree") {
    const orderId = `cf_${randomBytes(8).toString("hex")}`;
    const request = cashfreeOrderRequest({
      amountRupees: input.amountRupees,
      currency,
      orderId,
    });
    const response = await fetch(request.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-client-id": input.keyId,
        "x-client-secret": input.keySecret,
        "x-api-version": "2023-08-01",
      },
      body: JSON.stringify(request.body),
    });
    const json = await response.json().catch(() => null);
    const parsed = parseCashfreeOrder(json);
    if (!response.ok || !parsed) {
      throw new Error("cashfree order was not created");
    }
    return {
      providerOrderId: parsed.orderId,
      live: true,
      paymentSessionId: parsed.paymentSessionId,
      mode: process.env.CASHFREE_ENV === "sandbox" ? "sandbox" : "production",
    };
  }
  const request = razorpayOrderRequest({
    amountPaise: input.amountPaise,
    currency,
    receipt: input.receipt,
  });
  const response = await fetch(request.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Basic ${Buffer.from(`${input.keyId}:${input.keySecret}`).toString("base64")}`,
    },
    body: JSON.stringify(request.body),
  });
  const json = await response.json().catch(() => null);
  const parsed = parseRazorpayOrder(json);
  if (!response.ok || !parsed) {
    throw new Error("razorpay order was not created");
  }
  return {
    providerOrderId: parsed.id,
    live: true,
    paymentSessionId: "",
    mode: "production",
  };
}
