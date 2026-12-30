import Stripe from "stripe";
import { SubscriptionPlan } from "@bookflow/database";

let stripeClient: Stripe | null = null;

// Created on first use, so `next build` does not need STRIPE_SECRET_KEY
export function getStripe(): Stripe {
  if (!stripeClient) {
    const key = process.env["STRIPE_SECRET_KEY"];
    if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
    stripeClient = new Stripe(key, { typescript: true });
  }
  return stripeClient;
}

// ============================================================
// PLAN CONFIGURATION
// ============================================================

// Staff limits are TOTAL caps per plan (not added together).
// A business without an active paid plan or trial uses FREE_PLAN_MAX_STAFF.
export const FREE_PLAN_MAX_STAFF = 5;

export const PLAN_LIMITS = {
  [SubscriptionPlan.STARTER]: {
    maxStaff: 8,
    maxBookingsPerMonth: 50,
    features: ["email_reminders", "basic_analytics"],
  },
  [SubscriptionPlan.PRO]: {
    maxStaff: 10,
    maxBookingsPerMonth: null,
    features: [
      "email_reminders",
      "sms_reminders",
      "whatsapp_reminders",
      "advanced_analytics",
      "custom_branding",
    ],
  },
  [SubscriptionPlan.BUSINESS]: {
    maxStaff: 15,
    maxBookingsPerMonth: null,
    features: [
      "email_reminders",
      "sms_reminders",
      "whatsapp_reminders",
      "advanced_analytics",
      "custom_branding",
      "api_access",
      "white_label",
    ],
  },
};

export const STRIPE_PRICE_IDS = {
  [SubscriptionPlan.STARTER]: {
    monthly: process.env["STRIPE_STARTER_MONTHLY_PRICE_ID"]!,
    yearly: process.env["STRIPE_STARTER_YEARLY_PRICE_ID"]!,
  },
  [SubscriptionPlan.PRO]: {
    monthly: process.env["STRIPE_PRO_MONTHLY_PRICE_ID"]!,
    yearly: process.env["STRIPE_PRO_YEARLY_PRICE_ID"]!,
  },
  [SubscriptionPlan.BUSINESS]: {
    monthly: process.env["STRIPE_BUSINESS_MONTHLY_PRICE_ID"]!,
    yearly: process.env["STRIPE_BUSINESS_YEARLY_PRICE_ID"]!,
  },
};

// ============================================================
// STRIPE HELPERS
// ============================================================

export async function createStripeCustomer(
  email: string,
  name: string,
  metadata?: Record<string, string>,
) {
  return getStripe().customers.create({ email, name, metadata });
}

export async function createCheckoutSession({
  tenantId,
  userId,
  stripeCustomerId,
  priceId,
  successUrl,
  cancelUrl,
}: {
  tenantId: string;
  userId: string;
  stripeCustomerId: string;
  priceId: string;
  successUrl: string;
  cancelUrl: string;
}) {
  return getStripe().checkout.sessions.create({
    customer: stripeCustomerId,
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: {
      trial_period_days: 14,
      metadata: { tenantId, userId },
    },
    success_url: successUrl,
    cancel_url: cancelUrl,
    allow_promotion_codes: true,
    billing_address_collection: "required",
    metadata: { tenantId, userId },
  });
}

export async function createBillingPortalSession(customerId: string, returnUrl: string) {
  return getStripe().billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });
}

export async function createPaymentIntent({
  amount,
  currency,
  customerId,
  metadata,
}: {
  amount: number; // in cents
  currency: string;
  customerId?: string;
  metadata?: Record<string, string>;
}) {
  return getStripe().paymentIntents.create({
    amount,
    currency,
    customer: customerId,
    metadata,
    automatic_payment_methods: { enabled: true },
  });
}

export function constructWebhookEvent(payload: Buffer, signature: string): Stripe.Event {
  return getStripe().webhooks.constructEvent(
    payload,
    signature,
    process.env["STRIPE_WEBHOOK_SECRET"]!,
  );
}

export function getPlanFromPriceId(priceId: string): SubscriptionPlan | null {
  for (const [plan, prices] of Object.entries(STRIPE_PRICE_IDS)) {
    if (prices.monthly === priceId || prices.yearly === priceId) {
      return plan as SubscriptionPlan;
    }
  }
  return null;
}
