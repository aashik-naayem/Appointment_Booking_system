import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "@bookflow/database";
import { requireTenant } from "@/lib/permissions";
import { formatMoney } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireTenant();

  // tenantId in the filter makes sure a business can never open another business's customer
  const customer = await prisma.customer.findFirst({
    where: { id, tenantId: ctx.tenant.id, deletedAt: null },
    include: {
      appointments: {
        where: { deletedAt: null },
        orderBy: { startTime: "desc" },
        take: 50,
        include: { service: { select: { name: true } } },
      },
    },
  });

  if (!customer) notFound();

  const currency = ctx.tenant.currency;
  const timezone = ctx.tenant.timezone;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/customers"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to customers
        </Link>
        <div className="mt-3 flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{customer.name}</h1>
          {customer.status !== "ACTIVE" && (
            <span className="bg-muted rounded-full px-2 py-0.5 text-xs font-medium">
              {customer.status === "VIP" ? "VIP" : "Blacklisted"}
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="border-border bg-card rounded-lg border p-6 shadow-sm">
          <h2 className="mb-4 font-semibold">Contact</h2>
          <dl className="space-y-3 text-sm">
            <Row label="Email" value={customer.email} />
            <Row label="Phone" value={customer.phone ?? "—"} />
            {customer.notes && <Row label="Notes" value={customer.notes} />}
          </dl>
        </section>

        <section className="border-border bg-card rounded-lg border p-6 shadow-sm">
          <h2 className="mb-4 font-semibold">History</h2>
          <dl className="space-y-3 text-sm">
            <Row label="Total bookings" value={String(customer.totalBookings)} />
            <Row label="Completed" value={String(customer.completedBookings)} />
            <Row label="No-shows" value={String(customer.noShowCount)} />
            <Row label="Total spent" value={formatMoney(customer.totalSpent, currency)} />
            <Row
              label="Last visit"
              value={
                customer.lastVisitAt
                  ? formatInTimeZone(customer.lastVisitAt, timezone, "MMM d, yyyy")
                  : "—"
              }
            />
          </dl>
        </section>
      </div>

      <section className="border-border bg-card overflow-hidden rounded-lg border shadow-sm">
        <h2 className="px-6 py-4 font-semibold">Appointments</h2>
        {customer.appointments.length === 0 ? (
          <p className="text-muted-foreground px-6 pb-6 text-sm">No appointments yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-border border-y">
                <th className="text-muted-foreground px-6 py-3 text-left font-medium">Date</th>
                <th className="text-muted-foreground px-4 py-3 text-left font-medium">Service</th>
                <th className="text-muted-foreground px-4 py-3 text-left font-medium">Status</th>
                <th className="text-muted-foreground px-4 py-3 text-left font-medium">Total</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {customer.appointments.map((apt) => (
                <tr key={apt.id}>
                  <td className="px-6 py-3">
                    {formatInTimeZone(apt.startTime, apt.timezone, "MMM d, yyyy HH:mm")}
                  </td>
                  <td className="px-4 py-3">{apt.service.name}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={apt.status} />
                  </td>
                  <td className="px-4 py-3">{formatMoney(apt.totalAmount, currency)}</td>
                  <td className="px-6 py-3 text-right">
                    <Link href={`/appointments/${apt.id}`} className="text-primary hover:underline">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
