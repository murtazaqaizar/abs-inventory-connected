/**
 * The website's window into this software (connected storefront, 2026-12-13).
 *
 * Only the storefront's own server calls these APIs, with STOREFRONT_API_KEY in the
 * `x-storefront-key` header. Browsers never see the key.
 *
 * What leaves this file is deliberately narrow: website fields, a stock STATUS (not a
 * count) and order details the customer typed in. Purchase cost (latestCostPaisa),
 * supplier data and exact stock never go out.
 */
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getStockMap } from "@/lib/stock";
import type { OnlineFulfilment, OnlineOrderStatus, OnlinePayment, Prisma } from "@/generated/prisma/client";

export function storefrontKeyOk(req: Request): boolean {
  const expected = process.env.STOREFRONT_API_KEY;
  const given = req.headers.get("x-storefront-key");
  if (!expected || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function unauthorized() {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

export type StorefrontProduct = {
  code: string;
  slug: string;
  brand: string;
  model: string;
  name: string;
  departmentSlug: string;
  mode: "retail" | "sale" | "quote" | "oos";
  stockStatus: "in_stock" | "low_stock" | "out_of_stock";
  pricePkr: number | null;
  compareAtPkr?: number;
  savePct?: number;
  img: string;
  images: string[];
  alt: string;
  specs: string[];
  summary: string;
  featured?: boolean;
};

const ONLINE_SELECT = {
  id: true,
  code: true,
  name: true,
  model: true,
  minStockMilli: true,
  isQuoteOnly: true,
  retailPricePaisa: true,
  compareAtPricePaisa: true,
  storefrontSlug: true,
  storefrontDept: true,
  storefrontSummary: true,
  storefrontSpecs: true,
  storefrontImages: true,
  storefrontFeatured: true,
  brand: { select: { name: true } },
} satisfies Prisma.ProductSelect;

type OnlineRow = Prisma.ProductGetPayload<{ select: typeof ONLINE_SELECT }>;

function toStorefrontProduct(p: OnlineRow, stockMilli: number): StorefrontProduct | null {
  if (!p.storefrontSlug || !p.storefrontDept) return null;
  const quote = p.isQuoteOnly || p.retailPricePaisa == null;
  const stockStatus = stockMilli <= 0 ? "out_of_stock" : stockMilli <= p.minStockMilli ? "low_stock" : "in_stock";
  const pricePkr = quote ? null : Math.round(p.retailPricePaisa! / 100);
  const compareAtPkr =
    !quote && p.compareAtPricePaisa && p.compareAtPricePaisa > p.retailPricePaisa!
      ? Math.round(p.compareAtPricePaisa / 100)
      : undefined;
  const mode = quote ? "quote" : stockStatus === "out_of_stock" ? "oos" : compareAtPkr ? "sale" : "retail";
  const brand = p.brand?.name ?? "";
  const images = p.storefrontImages.length > 0 ? p.storefrontImages : ["/assets/img/photo-f194714985-960.webp"];
  return {
    code: p.code,
    slug: p.storefrontSlug,
    brand,
    model: p.model ?? "",
    name: p.name,
    departmentSlug: p.storefrontDept,
    mode,
    stockStatus,
    pricePkr,
    ...(compareAtPkr && pricePkr ? { compareAtPkr, savePct: Math.round((1 - pricePkr / compareAtPkr) * 100) } : {}),
    img: images[0],
    images,
    alt: `${brand} ${p.name}`.trim(),
    specs: p.storefrontSpecs,
    summary: p.storefrontSummary ?? "",
    ...(p.storefrontFeatured ? { featured: true } : {}),
  };
}

export async function listStorefrontProducts(): Promise<StorefrontProduct[]> {
  const rows = await prisma.product.findMany({
    where: { isOnline: true, active: true },
    select: ONLINE_SELECT,
    orderBy: [{ storefrontFeatured: "desc" }, { code: "asc" }],
  });
  const stock = await getStockMap(rows.map((r) => r.id));
  return rows
    .map((r) => toStorefrontProduct(r, stock.get(r.id) ?? 0))
    .filter((p): p is StorefrontProduct => p !== null);
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/** 03XXXXXXXXX from 03…, +92… or 92… forms; null when it is not a Pakistani mobile. */
export function normalisePkPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (/^03\d{9}$/.test(digits)) return digits;
  if (/^923\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  return null;
}

const FULFILMENT = { delivery: "DELIVERY", pickup: "PICKUP" } as const satisfies Record<string, OnlineFulfilment>;
const PAYMENT = { cod: "COD", bank: "BANK", pay_at_pickup: "PAY_AT_PICKUP" } as const satisfies Record<string, OnlinePayment>;
const FREE_SHIPPING_FROM_PAISA = 4999_00;
const STANDARD_SHIPPING_PAISA = 350_00;

export type PlaceOrderBody = {
  customer: { name: string; phone: string; city: string; address: string };
  fulfilment: keyof typeof FULFILMENT;
  payment: keyof typeof PAYMENT;
  note: string;
  items: Array<{ code: string; qty: number }>;
};

export class OrderInputError extends Error {}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Checks the customer's order and recomputes every price from the database. */
export async function placeOnlineOrder(raw: unknown) {
  const body = (raw ?? {}) as Partial<PlaceOrderBody>;
  const name = str(body.customer?.name, 80);
  const phone = normalisePkPhone(str(body.customer?.phone, 20));
  const fulfilment = FULFILMENT[body.fulfilment as keyof typeof FULFILMENT];
  const payment = PAYMENT[body.payment as keyof typeof PAYMENT];
  const city = str(body.customer?.city, 60);
  const address = str(body.customer?.address, 240);
  const note = str(body.note, 500);

  if (name.length < 2) throw new OrderInputError("Name is required.");
  if (!phone) throw new OrderInputError("Phone must be a Pakistani mobile number.");
  if (!fulfilment || !payment) throw new OrderInputError("Choose delivery or pickup, and a payment method.");
  if (fulfilment === "PICKUP" && payment === "COD") throw new OrderInputError("Cash on delivery is for delivery orders.");
  if (fulfilment === "DELIVERY" && payment === "PAY_AT_PICKUP") throw new OrderInputError("Pay at pickup is for pickup orders.");
  if (fulfilment === "DELIVERY" && (!city || address.length < 5)) throw new OrderInputError("City and address are needed for delivery.");

  const lines = new Map<string, number>();
  for (const it of Array.isArray(body.items) ? body.items : []) {
    const qty = Math.floor(Number(it?.qty));
    if (typeof it?.code !== "string" || !Number.isFinite(qty) || qty < 1 || qty > 999) {
      throw new OrderInputError("Every item needs a quantity from 1 to 999.");
    }
    lines.set(it.code, (lines.get(it.code) ?? 0) + qty);
  }
  if (lines.size === 0 || lines.size > 50) throw new OrderInputError("The cart is empty or too large.");

  const products = await prisma.product.findMany({
    where: { code: { in: [...lines.keys()] }, isOnline: true, active: true },
    select: { id: true, code: true, name: true, retailPricePaisa: true, isQuoteOnly: true, brand: { select: { name: true } } },
  });
  if (products.length !== lines.size) throw new OrderInputError("Some items are no longer on the website. Refresh the cart.");
  const priced = products.map((p) => {
    if (p.isQuoteOnly || p.retailPricePaisa == null) throw new OrderInputError(`${p.name} is quote-only. Ask for a quote on WhatsApp.`);
    return {
      productId: p.id,
      code: p.code,
      name: `${p.brand?.name ?? ""} ${p.name}`.trim(),
      qty: lines.get(p.code)!,
      unitPricePaisa: p.retailPricePaisa,
    };
  });
  const subtotal = priced.reduce((t, i) => t + i.qty * i.unitPricePaisa, 0);
  const shipping = fulfilment === "PICKUP" || subtotal >= FREE_SHIPPING_FROM_PAISA ? 0 : STANDARD_SHIPPING_PAISA;

  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 8; attempt++) {
    const ref = `ABS-${year}-${1000 + Math.floor(Math.random() * 9000)}`;
    try {
      const order = await prisma.onlineOrder.create({
        data: {
          ref, fulfilment, payment, note,
          customerName: name, customerPhone: phone, city: fulfilment === "PICKUP" ? city || "Karachi" : city,
          address: fulfilment === "PICKUP" ? "" : address,
          subtotalPaisa: subtotal, shippingPaisa: shipping, totalPaisa: subtotal + shipping,
          items: { create: priced },
          history: { create: [{ status: "PENDING" }] },
        },
        include: ORDER_INCLUDE,
      });
      return toStorefrontOrder(order);
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") continue; // ref taken, roll again
      throw e;
    }
  }
  throw new Error("Could not allocate an order reference.");
}

const ORDER_INCLUDE = {
  items: { include: { product: { select: { model: true, name: true, brand: { select: { name: true } } } } } },
  history: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.OnlineOrderInclude;

type OrderRow = Prisma.OnlineOrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

const lower = <T extends string>(v: T) => v.toLowerCase() as Lowercase<T>;

/** The storefront's Order shape (see abs-store-connected/src/lib/orders.ts). */
export function toStorefrontOrder(o: OrderRow) {
  return {
    ref: o.ref,
    createdAt: o.createdAt.toISOString(),
    customer: { name: o.customerName, phone: o.customerPhone, city: o.city, address: o.address },
    fulfilment: lower(o.fulfilment),
    payment: lower(o.payment),
    note: o.note,
    items: o.items.map((i) => ({
      code: i.code,
      brand: i.product.brand?.name ?? "",
      model: i.product.model ?? "",
      name: i.product.name,
      qty: i.qty,
      unitPkr: Math.round(i.unitPricePaisa / 100),
    })),
    subtotalPkr: Math.round(o.subtotalPaisa / 100),
    shippingPkr: Math.round(o.shippingPaisa / 100),
    totalPkr: Math.round(o.totalPaisa / 100),
    status: lower(o.status),
    history: o.history.map((h) => ({ status: lower(h.status), at: h.createdAt.toISOString() })),
  };
}

/** Order tracking: needs both the reference and the phone used on the order. */
export async function lookupOnlineOrder(ref: unknown, phone: unknown) {
  const p = normalisePkPhone(str(phone, 20));
  const r = str(ref, 20).toUpperCase();
  if (!p || !r) return null;
  const order = await prisma.onlineOrder.findUnique({ where: { ref: r }, include: ORDER_INCLUDE });
  if (!order || order.customerPhone !== p) return null;
  return toStorefrontOrder(order);
}

// ---------------------------------------------------------------------------
// Reviews. New ones wait in Website reviews until staff publish them.
// ---------------------------------------------------------------------------

export type StorefrontReview = {
  id: string;
  author: string;
  city: string;
  rating: number;
  title: string;
  body: string;
  verified: boolean;
  createdAt: string;
};

/** Published reviews of one product that is on the website. */
export async function listApprovedReviews(code: unknown): Promise<StorefrontReview[]> {
  const c = str(code, 40);
  if (!c) return [];
  const rows = await prisma.productReview.findMany({
    where: { status: "APPROVED", product: { code: c, isOnline: true } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rows.map((r) => ({
    id: r.id,
    author: r.author,
    city: r.city,
    rating: r.rating,
    title: r.title,
    body: r.body,
    verified: r.verified,
    createdAt: r.createdAt.toISOString(),
  }));
}

/** Saves a review as PENDING. Verified when the order number is a real order that includes this product. */
export async function submitStorefrontReview(raw: unknown): Promise<void> {
  const b = (raw ?? {}) as Record<string, unknown>;
  const code = str(b.productCode, 40);
  const author = str(b.author, 60);
  const city = str(b.city, 40);
  const title = str(b.title, 100);
  const body = str(b.body, 1500);
  const rating = Math.round(Number(b.rating));
  const orderRef = str(b.orderRef, 20).toUpperCase() || null;
  if (author.length < 2 || title.length < 3 || body.length < 10) {
    throw new OrderInputError("Please add your name, a headline and a few words about the product.");
  }
  if (!(rating >= 1 && rating <= 5)) throw new OrderInputError("Choose a rating from 1 to 5 stars.");
  const product = await prisma.product.findFirst({ where: { code, isOnline: true, active: true }, select: { id: true } });
  if (!product) throw new OrderInputError("That product is no longer on the website.");
  const verified = orderRef
    ? (await prisma.onlineOrderItem.count({
        where: { productId: product.id, order: { ref: orderRef, status: { not: "CANCELLED" } } },
      })) > 0
    : false;
  await prisma.productReview.create({ data: { productId: product.id, author, city, rating, title, body, orderRef, verified } });
}

export type { OnlineOrderStatus };
