/**
 * Unit tests for subscription plan limit enforcement.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { SubscriptionPlan, SubscriptionStatus } from "@bookflow/database";

// Mock prisma (vi.hoisted: vi.mock factories are hoisted above normal top-level consts)
const mockPrismaSubscription = vi.hoisted(() => ({
  findUnique: vi.fn(),
}));
const mockPrismaAppointment = vi.hoisted(() => ({
  count: vi.fn(),
}));
const mockPrismaStaff = vi.hoisted(() => ({
  count: vi.fn(),
}));

vi.mock("@bookflow/database", async () => {
  const actual = await vi.importActual<typeof import("@bookflow/database")>("@bookflow/database");
  return {
    ...actual,
    prisma: {
      appointment: mockPrismaAppointment,
      staff: mockPrismaStaff,
      subscription: mockPrismaSubscription,
    },
  };
});

// Import after mocking
const { checkBookingLimit, checkStaffLimit, checkSubscriptionFeature } =
  await import("@/lib/permissions");

describe("checkBookingLimit", () => {
  beforeEach(() => vi.clearAllMocks());

  it("allows booking when under limit", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.STARTER,
      status: SubscriptionStatus.ACTIVE,
      maxBookings: 50,
      bookingsThisMonth: 30,
    });
    const result = await checkBookingLimit("tenant-1");
    expect(result.allowed).toBe(true);
    expect(result.current).toBe(30);
    expect(result.limit).toBe(50);
  });

  it("blocks booking when limit reached", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.STARTER,
      status: SubscriptionStatus.ACTIVE,
      maxBookings: 50,
      bookingsThisMonth: 50,
    });
    const result = await checkBookingLimit("tenant-1");
    expect(result.allowed).toBe(false);
  });

  it("blocks booking when over limit", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.STARTER,
      status: SubscriptionStatus.ACTIVE,
      maxBookings: 50,
      bookingsThisMonth: 51,
    });
    const result = await checkBookingLimit("tenant-1");
    expect(result.allowed).toBe(false);
  });

  it("allows unlimited bookings for PRO plan", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.PRO,
      status: SubscriptionStatus.ACTIVE,
      maxBookings: null,
      bookingsThisMonth: 999,
    });
    const result = await checkBookingLimit("tenant-1");
    expect(result.allowed).toBe(true);
    expect(result.limit).toBeNull();
  });

  it("blocks booking when subscription is cancelled", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.PRO,
      status: SubscriptionStatus.CANCELED,
      maxBookings: null,
      bookingsThisMonth: 0,
    });
    const result = await checkBookingLimit("tenant-1");
    expect(result.allowed).toBe(false);
  });

  it("allows booking during trial", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.STARTER,
      status: SubscriptionStatus.TRIALING,
      maxBookings: 50,
      bookingsThisMonth: 10,
    });
    const result = await checkBookingLimit("tenant-1");
    expect(result.allowed).toBe(true);
  });

  it("allows bookings under the default free-plan limit when no subscription exists", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce(null);
    mockPrismaAppointment.count.mockResolvedValueOnce(99);
    const result = await checkBookingLimit("tenant-1");
    expect(result).toEqual({ allowed: true, current: 99, limit: 100 });
  });

  it("blocks bookings at the default free-plan limit when no subscription exists", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce(null);
    mockPrismaAppointment.count.mockResolvedValueOnce(100);
    const result = await checkBookingLimit("tenant-1");
    expect(result).toEqual({ allowed: false, current: 100, limit: 100 });
  });

  it("treats an infinite configured limit as unlimited", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.PRO,
      status: SubscriptionStatus.ACTIVE,
      maxBookings: Infinity,
      bookingsThisMonth: 999,
    });
    const result = await checkBookingLimit("tenant-1");
    expect(result.allowed).toBe(true);
    expect(result.limit).toBeNull();
  });
});

describe("checkSubscriptionFeature", () => {
  beforeEach(() => vi.clearAllMocks());

  it("PRO plan has SMS feature", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.PRO,
      status: SubscriptionStatus.ACTIVE,
    });
    expect(await checkSubscriptionFeature("t1", "sms")).toBe(true);
  });

  it("STARTER plan does NOT have SMS", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.STARTER,
      status: SubscriptionStatus.ACTIVE,
    });
    expect(await checkSubscriptionFeature("t1", "sms")).toBe(false);
  });

  it("BUSINESS plan has API access", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.BUSINESS,
      status: SubscriptionStatus.ACTIVE,
    });
    expect(await checkSubscriptionFeature("t1", "api_access")).toBe(true);
  });

  it("PRO plan does NOT have API access", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.PRO,
      status: SubscriptionStatus.ACTIVE,
    });
    expect(await checkSubscriptionFeature("t1", "api_access")).toBe(false);
  });

  it("returns false when subscription is past_due", async () => {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce({
      plan: SubscriptionPlan.PRO,
      status: SubscriptionStatus.PAST_DUE,
    });
    expect(await checkSubscriptionFeature("t1", "sms")).toBe(false);
  });
});

describe("checkStaffLimit", () => {
  beforeEach(() => vi.clearAllMocks());

  function setup(
    subscription: { plan: SubscriptionPlan; status: SubscriptionStatus } | null,
    staffCount: number,
  ) {
    mockPrismaSubscription.findUnique.mockResolvedValueOnce(subscription);
    mockPrismaStaff.count.mockResolvedValueOnce(staffCount);
  }

  it("free plan (no subscription) allows staff up to 5 in total", async () => {
    setup(null, 4);
    expect(await checkStaffLimit("t1")).toEqual({ allowed: true, current: 4, limit: 5 });
  });

  it("free plan blocks the 6th staff member", async () => {
    setup(null, 5);
    expect(await checkStaffLimit("t1")).toEqual({ allowed: false, current: 5, limit: 5 });
  });

  it.each([
    [SubscriptionPlan.STARTER, 8],
    [SubscriptionPlan.PRO, 10],
    [SubscriptionPlan.BUSINESS, 15],
  ] as const)("%s plan allows %i staff in total", async (plan, limit) => {
    setup({ plan, status: SubscriptionStatus.ACTIVE }, limit - 1);
    expect(await checkStaffLimit("t1")).toEqual({ allowed: true, current: limit - 1, limit });

    setup({ plan, status: SubscriptionStatus.ACTIVE }, limit);
    expect(await checkStaffLimit("t1")).toEqual({ allowed: false, current: limit, limit });
  });

  it("uses the plan limit during a trial", async () => {
    setup({ plan: SubscriptionPlan.STARTER, status: SubscriptionStatus.TRIALING }, 7);
    expect(await checkStaffLimit("t1")).toEqual({ allowed: true, current: 7, limit: 8 });
  });

  it("falls back to the free limit when the subscription is cancelled", async () => {
    setup({ plan: SubscriptionPlan.PRO, status: SubscriptionStatus.CANCELED }, 5);
    expect(await checkStaffLimit("t1")).toEqual({ allowed: false, current: 5, limit: 5 });
  });

  it("falls back to the free limit when the subscription is past due", async () => {
    setup({ plan: SubscriptionPlan.BUSINESS, status: SubscriptionStatus.PAST_DUE }, 3);
    expect(await checkStaffLimit("t1")).toEqual({ allowed: true, current: 3, limit: 5 });
  });
});
