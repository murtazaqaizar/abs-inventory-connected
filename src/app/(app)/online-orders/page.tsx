import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/guards";
import { formatPKR } from "@/lib/money";
import { Badge, EmptyState, Panel, PageHeader, rowClass, tableClass, tdClass, tdNumClass, thClass, thNumClass } from "@/components/ui";
import type { OnlineOrderStatus, Prisma } from "@/generated/prisma/client";
import { FULFILMENT_LABEL, PAYMENT_LABEL, STATUS_LABEL, STATUS_TONE } from "./status";

const TABS: { key: string; label: string; statuses: OnlineOrderStatus[] }[] = [
  { key: "open", label: "To do", statuses: ["PENDING", "CONFIRMED", "READY", "DISPATCHED"] },
  { key: "new", label: "New", statuses: ["PENDING"] },
  { key: "done", label: "Completed", statuses: ["COMPLETED"] },
  { key: "cancelled", label: "Cancelled", statuses: ["CANCELLED"] },
  { key: "all", label: "All", statuses: [] },
];

export default async function OnlineOrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requirePage("onlineOrders");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const where: Prisma.OnlineOrderWhereInput = tab.statuses.length ? { status: { in: tab.statuses } } : {};

  const [orders, counts] = await Promise.all([
    prisma.onlineOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { _count: { select: { items: true } } },
    }),
    prisma.onlineOrder.groupBy({ by: ["status"], _count: true }),
  ]);
  const countOf = (statuses: OnlineOrderStatus[]) =>
    counts.filter((c) => statuses.length === 0 || statuses.includes(c.status)).reduce((t, c) => t + c._count, 0);

  return (
    <div>
      <PageHeader
        title="Online orders"
        description="Orders placed on the website. Confirm each one with the customer on WhatsApp, then make it a quotation and bill it as usual. Nothing leaves stock until the bill is made."
      />
      <nav aria-label="Order status" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const active = t.key === tab.key;
          return (
            <Link
              key={t.key}
              href={t.key === "open" ? "/online-orders" : `/online-orders?tab=${t.key}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${
                active ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-ink hover:bg-surface-alt"
              }`}
            >
              {t.label} <span className="font-mono text-ink-muted">{countOf(t.statuses)}</span>
            </Link>
          );
        })}
      </nav>

      <Panel>
        {orders.length === 0 ? (
          <EmptyState>{tab.key === "open" ? "No website orders waiting. New ones appear here as customers place them." : "No orders here."}</EmptyState>
        ) : (
          <div className="tablewrap">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={thClass}>Order</th>
                  <th className={thClass}>Placed</th>
                  <th className={thClass}>Customer</th>
                  <th className={thClass}>How</th>
                  <th className={thClass}>Status</th>
                  <th className={thNumClass}>Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className={`${rowClass} ${o.status === "CANCELLED" ? "opacity-55" : ""}`}>
                    <td className={`${tdClass} font-mono`} data-label="Order">
                      <Link href={`/online-orders/${o.ref}`} className="text-accent underline">
                        {o.ref}
                      </Link>
                    </td>
                    <td className={`${tdClass} font-mono text-ink-muted`} data-label="Placed">
                      {o.createdAt.toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" })}
                    </td>
                    <td className={tdClass} data-label="Customer">
                      {o.customerName}
                      <span className="block font-mono text-[13px] text-ink-muted">{o.customerPhone}</span>
                    </td>
                    <td className={tdClass} data-label="How">
                      {FULFILMENT_LABEL[o.fulfilment]}
                      <span className="block text-[13px] text-ink-muted">
                        {PAYMENT_LABEL[o.payment]} · {o._count.items} item{o._count.items === 1 ? "" : "s"}
                      </span>
                    </td>
                    <td className={tdClass} data-label="Status">
                      <Badge tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Badge>
                      {o.quotationId && <span className="mt-1 block text-[13px] text-ink-muted">Quotation made</span>}
                    </td>
                    <td className={tdNumClass} data-label="Total">
                      {formatPKR(o.totalPaisa)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
