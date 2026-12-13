"use server";

// Website orders. Changing an order's status never moves stock or money: an
// order is a request. Stock leaves only when its quotation becomes a bill,
// through the normal billing screen.

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { safeAction } from "@/lib/action-errors";
import { TX_OPTIONS } from "@/lib/tx";
import { requirePermApi } from "@/lib/guards";
import { audit } from "@/lib/audit";
import type { OnlineOrderStatus } from "@/generated/prisma/client";
import { STATUS_LABEL, nextStatuses } from "./status";

type Result = { ok: true; quotationId?: string } | { ok: false; error: string };

export async function setOnlineOrderStatus(ref: string, status: OnlineOrderStatus): Promise<Result> {
  return safeAction(
    async () => {
      const user = await requirePermApi("onlineOrders");
      const order = await prisma.onlineOrder.findUnique({ where: { ref }, select: { id: true, status: true, fulfilment: true } });
      if (!order) return { ok: false, error: "That order no longer exists." };
      if (!nextStatuses(order.status, order.fulfilment).includes(status)) {
        return { ok: false, error: `This order can't go from ${STATUS_LABEL[order.status]} to ${STATUS_LABEL[status]}.` };
      }
      await prisma.onlineOrder.update({
        where: { id: order.id },
        data: { status, history: { create: { status, byUserId: user.id } } },
      });
      await audit(user, "online_order_status", "OnlineOrder", order.id, `${ref}: ${STATUS_LABEL[status]}`);
      revalidatePath("/online-orders");
      revalidatePath(`/online-orders/${ref}`);
      return { ok: true };
    },
    (error) => ({ ok: false, error })
  );
}

/**
 * Copies the order into an OPEN quotation for this customer (found by phone, or
 * created), at the prices the customer saw. A delivery charge becomes its own line.
 * From there the counter makes the bill as usual.
 */
export async function makeQuotationFromOnlineOrder(ref: string): Promise<Result> {
  return safeAction(
    async () => {
      const user = await requirePermApi("quotations");
      await requirePermApi("onlineOrders");
      const order = await prisma.onlineOrder.findUnique({
        where: { ref },
        include: { items: { include: { product: { select: { latestCostPaisa: true } } } } },
      });
      if (!order) return { ok: false, error: "That order no longer exists." };
      if (order.quotationId) return { ok: true, quotationId: order.quotationId };
      if (order.status === "CANCELLED") return { ok: false, error: "This order was cancelled." };

      const quotationId = await prisma.$transaction(async (tx) => {
        const customer =
          (await tx.customer.findFirst({ where: { phone: order.customerPhone, isCashCustomer: false } })) ??
          (await tx.customer.create({ data: { name: order.customerName, phone: order.customerPhone } }));
        const quote = await tx.quotation.create({
          data: {
            customerId: customer.id,
            createdById: user.id,
            notes: `Website order ${order.ref}${order.note ? ` · ${order.note}` : ""}`,
            items: {
              create: [
                ...order.items.map((i) => ({
                  productId: i.productId,
                  qtyMilli: i.qty * 1000,
                  ratePaisa: i.unitPricePaisa,
                  unitCostPaisa: i.product.latestCostPaisa,
                })),
                ...(order.shippingPaisa > 0
                  ? [{ description: "Delivery charge", qtyMilli: 1000, ratePaisa: order.shippingPaisa, unit: "job" }]
                  : []),
              ],
            },
          },
        });
        await tx.onlineOrder.update({
          where: { id: order.id },
          data: {
            quotationId: quote.id,
            ...(order.status === "PENDING"
              ? { status: "CONFIRMED", history: { create: { status: "CONFIRMED", byUserId: user.id } } }
              : {}),
          },
        });
        return quote.id;
      }, TX_OPTIONS);

      await audit(user, "online_order_quote", "OnlineOrder", order.id, `${ref}: made into a quotation`);
      revalidatePath("/online-orders");
      revalidatePath(`/online-orders/${ref}`);
      revalidatePath("/quotations");
      return { ok: true, quotationId };
    },
    (error) => ({ ok: false, error })
  );
}
