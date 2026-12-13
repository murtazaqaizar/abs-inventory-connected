import type { OnlineFulfilment, OnlineOrderStatus, OnlinePayment } from "@/generated/prisma/client";

export const STATUS_LABEL: Record<OnlineOrderStatus, string> = {
  PENDING: "New, not confirmed",
  CONFIRMED: "Confirmed",
  READY: "Ready for pickup",
  DISPATCHED: "Dispatched",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const STATUS_TONE: Record<OnlineOrderStatus, "neutral" | "green" | "amber" | "red"> = {
  PENDING: "amber",
  CONFIRMED: "neutral",
  READY: "neutral",
  DISPATCHED: "neutral",
  COMPLETED: "green",
  CANCELLED: "red",
};

export const FULFILMENT_LABEL: Record<OnlineFulfilment, string> = { DELIVERY: "Delivery", PICKUP: "Shop pickup" };
export const PAYMENT_LABEL: Record<OnlinePayment, string> = {
  COD: "Cash on delivery",
  BANK: "Bank transfer",
  PAY_AT_PICKUP: "Pay at pickup",
};

/** Where an order can go next. Delivery goes through Dispatched, pickup through Ready. */
export function nextStatuses(status: OnlineOrderStatus, fulfilment: OnlineFulfilment): OnlineOrderStatus[] {
  switch (status) {
    case "PENDING":
      return ["CONFIRMED", "CANCELLED"];
    case "CONFIRMED":
      return [fulfilment === "PICKUP" ? "READY" : "DISPATCHED", "CANCELLED"];
    case "READY":
    case "DISPATCHED":
      return ["COMPLETED", "CANCELLED"];
    default:
      return [];
  }
}
