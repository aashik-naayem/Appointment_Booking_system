import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "@bookflow/database";
import { requireTenant } from "@/lib/permissions";
import { formatMoney } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Appointment" };

export default async function AppointmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenant();

  // tenantId in the filter makes sure a business can never open another business's appointment
  const appointment = await prisma.appointment.findFirst({
    where: { id, tenantId: ctx.tenant.id, deletedAt: null },
    include: {
      service: { select: { name: true } },
      staff: { select: { name: true } },
      customer: { select: { id: true, name: true, email: true, phone: true } },
      payment: { select: { status: true, amount: true } },
    },
  });

  if (!appointment) notFound();

  const currency = ctx.tenant.currency;
  const date = formatInTimeZone(appointment.startTime, appointment.timezone, "EEEE, MMM d, yyyy");
  const start = formatInTimeZone(appointment.startTime, appointment.timezone, "HH:mm");
  const end = formatInTimeZone(appointment.endTime, appointment.timezone, "HH:mm");

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/appointments"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to appointments
        </Link>
        <div className="mt-3 flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Appointment details</h1>
          <StatusBadge status={appointment.status} />
        </div>
        <p className="text-muted-foreground mt-1 text-sm">
          Reference: <span className="font-mono">{appointment.bookingReference}</span>
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="border-border bg-card rounded-lg border p-6 shadow-sm">
          <h2 className="mb-4 font-semibold">Booking</h2>
          <dl className="space-y-3 text-sm">
            <Row label="Service" value={appointment.service.name} />
            <Row label="Date" value={date} />
            <Row label="Time" value={`${start} – ${end} (${appointment.timezone})`} />
            <Row label="Duration" value={`${appointment.duration} minutes`} />
            <Row label="Staff" value={appointment.staff?.name ?? "Not assigned"} />
          </dl>
        </section>

        <section className="border-border bg-card rounded-lg border p-6 shadow-sm">
          <h2 className="mb-4 font-semibold">Customer</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">
                <Link href={`/customers/${appointment.customer.id}`} className="hover:underline">
                  {appointment.customer.name}
                </Link>
              </dd>
            </div>
            <Row label="Email" value={appointment.customer.email} />
            <Row label="Phone" value={appointment.customer.phone ?? "—"} />
          </dl>
        </section>

        <section className="border-border bg-card rounded-lg border p-6 shadow-sm">
          <h2 className="mb-4 font-semibold">Payment</h2>
          <dl className="space-y-3 text-sm">
            <Row label="Service price" value={formatMoney(appointment.servicePrice, currency)} />
            <Row label="Discount" value={formatMoney(appointment.discount, currency)} />
            <Row label="Deposit" value={formatMoney(appointment.depositAmount, currency)} />
            <Row label="Total" value={formatMoney(appointment.totalAmount, currency)} />
            <Row label="Payment status" value={appointment.payment?.status ?? "No payment"} />
          </dl>
        </section>

        {(appointment.customerNotes || appointment.internalNotes || appointment.cancelledAt) && (
          <section className="border-border bg-card rounded-lg border p-6 shadow-sm">
            <h2 className="mb-4 font-semibold">Notes</h2>
            <dl className="space-y-3 text-sm">
              {appointment.customerNotes && (
                <Row label="Customer note" value={appointment.customerNotes} />
              )}
              {appointment.internalNotes && (
                <Row label="Internal note" value={appointment.internalNotes} />
              )}
              {appointment.cancelledAt && (
                <Row
                  label="Cancelled"
                  value={
                    appointment.cancellationReason
                      ? `${formatInTimeZone(appointment.cancelledAt, appointment.timezone, "MMM d, yyyy HH:mm")} – ${appointment.cancellationReason}`
                      : formatInTimeZone(
                          appointment.cancelledAt,
                          appointment.timezone,
                          "MMM d, yyyy HH:mm",
                        )
                  }
                />
              )}
            </dl>
          </section>
        )}
      </div>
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
