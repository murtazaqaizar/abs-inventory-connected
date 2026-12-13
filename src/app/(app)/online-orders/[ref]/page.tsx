import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { formatPKR } from "@/lib/money";
import { Badge, Panel, PageHeader, tableClass, tdClass, tdNumClass, thClass, thNumClass } from "@/components/ui";
import { OrderActions } from "../order-actions";
import { FULFILMENT_LABEL, PAYMENT_LABEL, STATUS_LABEL, STATUS_TONE, nextStatuses } from "../status";

const when = (d: Date) => d.toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" });

export default async function OnlineOrderPage({ params }: { params: Promise<{ ref: string }> }) {
  const user = await requirePage("onlineOrders");
  const { ref } = await params;
  const order = await prisma.onlineOrder.findUnique({
    where: { ref: decodeURIComponent(ref) },
    include: {
      items: { include: { product: { select: { id: true, model: true } } } },
      history: { orderBy: { createdAt: "asc" } },
      quotation: { select: { id: true, number: true, status: true, invoice: { select: { id: true, number: true } } } },
    },
  });
  if (!order) notFound();

  const byIds = [...new Set(order.history.map((h) => h.byUserId).filter((id): id is string => !!id))];
  const people = new Map(
    (await prisma.user.findMany({ where: { id: { in: byIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name])
  );
  const canQuote = !order.quotationId && order.status !== "CANCELLED" && can(user.access, "quotations");
  const waDigits = `92${order.customerPhone.slice(1)}`;
  const waText = `Assalam o Alaikum ${order.customerName}, this is Abdullah Bhai & Sons about your website order ${order.ref}.`;

  return (
    <div>
      <PageHeader
        title={`Order ${order.ref}`}
        description={`Placed ${when(order.createdAt)} on the website.`}
        action={
          <Link href="/online-orders" className="text-sm text-accent underline">
            All online orders
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <Badge tone={STATUS_TONE[order.status]}>{STATUS_LABEL[order.status]}</Badge>
              <OrderActions orderRef={order.ref} next={nextStatuses(order.status, order.fulfilment)} canQuote={canQuote} />
            </div>
            {order.quotation && (
              <p className="border-t border-line px-4 py-3 text-[15px]">
                Made into quotation <span className="font-mono">Q-{order.quotation.number}</span>
                {order.quotation.invoice ? (
                  <>
                    , billed as{" "}
                    <Link href={`/billing/${order.quotation.invoice.id}`} className="text-accent underline">
                      bill #{order.quotation.invoice.number}
                    </Link>
                    .
                  </>
                ) : order.quotation.status === "OPEN" ? (
                  <>
                    .{" "}
                    <Link href={`/quotations/${order.quotation.id}/convert`} className="text-accent underline">
                      Make the bill
                    </Link>{" "}
                    when the customer pays or collects.
                  </>
                ) : (
                  "."
                )}
              </p>
            )}
          </Panel>

          <Panel>
            <div className="tablewrap">
              <table className={`${tableClass} min-w-0`}>
                <thead>
                  <tr>
                    <th className={thClass}>Item</th>
                    <th className={thNumClass}>Qty</th>
                    <th className={thNumClass}>Price</th>
                    <th className={thNumClass}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i.id}>
                      <td className={tdClass} data-label="Item">
                        {i.name}
                        <span className="block font-mono text-[13px] text-ink-muted">
                          {i.code}
                          {i.product.model ? ` · ${i.product.model}` : ""}
                        </span>
                      </td>
                      <td className={tdNumClass} data-label="Qty">{i.qty}</td>
                      <td className={tdNumClass} data-label="Price">{formatPKR(i.unitPricePaisa)}</td>
                      <td className={tdNumClass} data-label="Amount">{formatPKR(i.qty * i.unitPricePaisa)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 border-t border-line p-4 text-[15px]">
              <dt className="text-ink-muted">Subtotal</dt>
              <dd className="text-right font-mono">{formatPKR(order.subtotalPaisa)}</dd>
              <dt className="text-ink-muted">Delivery</dt>
              <dd className="text-right font-mono">{order.shippingPaisa ? formatPKR(order.shippingPaisa) : "Free"}</dd>
              <dt className="font-semibold">Total</dt>
              <dd className="text-right font-mono font-semibold">{formatPKR(order.totalPaisa)}</dd>
            </dl>
          </Panel>
        </div>

        <div className="flex flex-col gap-4">
          <Panel>
            <div className="flex flex-col gap-3 p-4 text-[15px]">
              <h2 className="font-semibold">Customer</h2>
              <p>
                {order.customerName}
                <span className="block font-mono text-ink-muted">{order.customerPhone}</span>
              </p>
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}`}
                target="_blank"
                rel="noreferrer"
                className="text-accent underline"
              >
                Message on WhatsApp
              </a>
              <p>
                <span className="block text-ink-muted">{FULFILMENT_LABEL[order.fulfilment]}</span>
                {order.fulfilment === "DELIVERY" ? `${order.address}, ${order.city}` : "Collects from the shop"}
              </p>
              <p>
                <span className="block text-ink-muted">Payment</span>
                {PAYMENT_LABEL[order.payment]}
              </p>
              {order.note && (
                <p>
                  <span className="block text-ink-muted">Customer note</span>
                  {order.note}
                </p>
              )}
            </div>
          </Panel>
          <Panel>
            <div className="p-4 text-[15px]">
              <h2 className="mb-2 font-semibold">History</h2>
              <ol className="flex flex-col gap-1.5">
                {order.history.map((h) => (
                  <li key={h.id}>
                    {STATUS_LABEL[h.status]}
                    <span className="block text-[13px] text-ink-muted">
                      {when(h.createdAt)} · {h.byUserId ? people.get(h.byUserId) ?? "Staff" : "Customer, on the website"}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
