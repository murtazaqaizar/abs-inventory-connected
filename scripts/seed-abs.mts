/**
 * Seeds the CONNECTED Abdullah Bhai & Sons demo with invented data:
 * 50 products that are live on the website, 10 that stay in the back office only,
 * opening stock, logins, money accounts, a few website orders and reviews.
 *
 *   npm run abs:seed
 *
 * Everything here is made up for a client demo. Costs, stock and orders are invented;
 * product names follow the brands the shop carries. Photos are stand-ins that the
 * storefront serves from its own /assets folder until real photos arrive.
 *
 * Safe to re-run: it empties the business tables first and rebuilds them.
 *
 * Guard: refuses to run anywhere except the new ABS Supabase project, schema "inventory".
 * It must never touch the demo or Abdullah inventory databases.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { DEFAULT_STAFF_PERMISSIONS } from "../src/lib/permissions.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const parsed = new URL(url);
const schema = parsed.searchParams.get("schema");
const ALLOWED_PROJECT = "uwoqjoksrbjmmgpvonwl";
if (!parsed.username.endsWith(ALLOWED_PROJECT) || schema !== "inventory") {
  console.error("REFUSING TO RUN: this seed only runs on the new ABS project, schema inventory.");
  process.exit(1);
}
console.log(`Seeding ABS connected demo into ${parsed.hostname} (schema ${schema}) ...`);

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url, ssl: { rejectUnauthorized: false } }, { schema }),
});

// Deterministic, so two runs look the same.
let s = 11;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const paisa = (rupees: number) => Math.round(rupees * 100);
const M = (qty: number) => Math.round(qty * 1000); // stock is stored in thousandths
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

type SeedProduct = {
  code: string; slug: string; brand: string; model: string; name: string; dept: string;
  mode: "retail" | "sale" | "quote" | "oos"; stock: "in_stock" | "low_stock" | "out_of_stock";
  pricePkr: number | null; compareAtPkr: number | null; img: string; specs: string[];
  summary: string; featured: boolean; flagship: boolean;
};
const ONLINE: SeedProduct[] = JSON.parse(
  readFileSync(new URL("../prisma/abs-online-catalog.json", import.meta.url), "utf8")
);

// Stocked in the shop but not listed on the website, so the "publish" switch has
// something to switch on. Consumables and spares a counter sells, not a web shop.
const BACK_OFFICE_ONLY = [
  { code: "PRD-0601", brand: "INGCO", model: "CD1151", name: "Cutting Disc 4\" 1.2mm", dept: "power-tools", cost: 38, min: 100, qty: 640 },
  { code: "PRD-0602", brand: "INGCO", model: "GD1001", name: "Grinding Disc 4\" 6mm", dept: "power-tools", cost: 85, min: 50, qty: 220 },
  { code: "PRD-0603", brand: "TOTAL", model: "TAC2311001", name: "Flap Disc 4\" 80 Grit", dept: "power-tools", cost: 110, min: 40, qty: 160 },
  { code: "PRD-0604", brand: "WADFOW", model: "WHB1212", name: "Hacksaw Blade 12\" 24 TPI", dept: "hand-tools", cost: 60, min: 100, qty: 70 },
  { code: "PRD-0605", brand: "INGCO", model: "WR2501", name: "Welding Rod 2.5mm (5 kg pack)", dept: "welding-heavy", cost: 1450, min: 10, qty: 36 },
  { code: "PRD-0606", brand: "INGCO", model: "CB1001", name: "Carbon Brush Pair (Grinder)", dept: "power-tools", cost: 120, min: 30, qty: 95 },
  { code: "PRD-0607", brand: "TOTAL", model: "TAC2101", name: "Chuck Key 13mm", dept: "power-tools", cost: 90, min: 20, qty: 44 },
  { code: "PRD-0608", brand: "WADFOW", model: "WSG1101", name: "Safety Goggles Clear", dept: "workshop-storage", cost: 140, min: 24, qty: 60 },
  { code: "PRD-0609", brand: "INGCO", model: "HGVC01", name: "Cotton Work Gloves (pair)", dept: "workshop-storage", cost: 95, min: 50, qty: 180 },
  { code: "PRD-0610", brand: "TOTAL", model: "TAC4101", name: "SDS-Plus Chisel 250mm", dept: "power-tools", cost: 380, min: 12, qty: 28 },
];

const DEPT_NAME: Record<string, string> = {
  "cordless-tools": "Cordless Tools",
  "power-tools": "Power Tools",
  "hand-tools": "Hand Tools",
  "tool-sets-kits": "Tool Sets & Kits",
  "welding-heavy": "Welding & Heavy Machines",
  "washers-vacuums": "Pressure Washers & Vacuums",
  "air-pneumatic": "Air & Pneumatic",
  "measuring-layout": "Measuring & Layout",
  "workshop-storage": "Workshop, Garden & Safety",
};

async function wipe() {
  // Everything the shop creates. Units, colours and the Shop location come from
  // migrations and stay. CASCADE follows the foreign keys.
  const tables = [
    "OnlineOrderEvent", "OnlineOrderItem", "OnlineOrder", "ProductReview",
    "QuotationPayment", "QuotationItem", "Quotation", "PurchaseOrderItem", "PurchaseOrder",
    "CreditNoteItem", "CreditNote", "InvoicePayment", "InvoiceItem", "PaymentAllocation", "Payment", "Cheque", "Invoice",
    "SupplierPaymentAllocation", "SupplierLedgerEntry", "PurchaseItem", "Purchase", "Supplier",
    "StockMovement", "StockTransfer", "ProductColor", "CustomerProductPrice", "Customer",
    "MoneyMovement", "Expense", "MoneyAccount", "ProductImport", "BillImport", "AuditLog",
    "Product", "Brand",
  ];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${schema}"."${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await prisma.category.deleteMany();
}

async function main() {
  await wipe();

  await prisma.businessSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
  await prisma.businessSettings.update({
    where: { id: "default" },
    data: {
      name: "Abdullah Bhai & Sons",
      tagline: "Industrial & Power Tools",
      address: "Serai Road, Karachi",
      phone: null,
      mode: "NONE",
    },
  });

  // Demo logins. Change them with `npm run user:set` before showing anyone outside the team.
  const [ownerPass, staffPass] = await Promise.all([bcrypt.hash("abs-demo-2026", 10), bcrypt.hash("abs-demo-2026", 10)]);
  await prisma.user.upsert({
    where: { username: "owner" },
    update: { passwordHash: ownerPass, role: "OWNER", name: "Owner" },
    create: { name: "Owner", username: "owner", passwordHash: ownerPass, role: "OWNER" },
  });
  await prisma.user.upsert({
    where: { username: "staff" },
    update: { passwordHash: staffPass, role: "STAFF", name: "Counter Staff", permissions: DEFAULT_STAFF_PERMISSIONS },
    create: { name: "Counter Staff", username: "staff", passwordHash: staffPass, role: "STAFF", permissions: DEFAULT_STAFF_PERMISSIONS },
  });

  const cash = await prisma.moneyAccount.create({ data: { name: "Cash in Hand", kind: "CASH" } });
  const bank = await prisma.moneyAccount.create({ data: { name: "Bank", kind: "BANK" } });
  await prisma.moneyMovement.createMany({
    data: [
      { accountId: cash.id, type: "ADJUST", amountPaisa: paisa(150_000), note: "Opening cash in hand", date: daysAgo(30) },
      { accountId: bank.id, type: "ADJUST", amountPaisa: paisa(400_000), note: "Opening bank balance", date: daysAgo(30) },
    ],
  });
  await prisma.customer.create({ data: { name: "Cash Sale", isCashCustomer: true } });
  const supplier = await prisma.supplier.create({ data: { name: "Tool Importer (demo)" } });
  void supplier;

  // Brands and one category per website department, all counted by the piece.
  const brandId = new Map<string, string>();
  for (const name of [...new Set([...ONLINE.map((p) => p.brand), ...BACK_OFFICE_ONLY.map((p) => p.brand)])]) {
    brandId.set(name, (await prisma.brand.create({ data: { name } })).id);
  }
  const categoryId = new Map<string, string>();
  for (const [slug, name] of Object.entries(DEPT_NAME)) {
    categoryId.set(slug, (await prisma.category.create({ data: { name, unitId: "unit_piece" } })).id);
  }

  // --- 50 products live on the website -----------------------------------------
  const productIdByCode = new Map<string, string>();
  for (const p of ONLINE) {
    const quote = p.mode === "quote" || p.pricePkr == null;
    // Invented landed cost: about 70-80% of the website price. Quote-only items get
    // a cost in the same range as similar machines. Never sent to the website.
    const retail = p.pricePkr ?? 0;
    const costRs = quote ? int(45_000, 160_000) : Math.round(retail * (0.7 + rnd() * 0.1));
    const qty = p.stock === "in_stock" ? int(8, 30) : p.stock === "low_stock" ? int(1, 3) : 0;
    const min = p.stock === "in_stock" ? 4 : 5;

    const row = await prisma.product.create({
      data: {
        code: p.code,
        name: p.name,
        brandId: brandId.get(p.brand),
        model: p.model,
        categoryId: categoryId.get(p.dept),
        specification: p.specs.join(", "),
        minStockMilli: M(min),
        latestCostPaisa: paisa(costRs),
        isOnline: true,
        isQuoteOnly: quote,
        retailPricePaisa: quote ? null : paisa(retail),
        compareAtPricePaisa: p.compareAtPkr ? paisa(p.compareAtPkr) : null,
        storefrontSlug: p.slug,
        storefrontDept: p.dept,
        storefrontSummary: p.summary,
        storefrontSpecs: p.specs,
        storefrontImages: [p.img],
        storefrontFeatured: p.featured || p.flagship,
      },
    });
    productIdByCode.set(p.code, row.id);
    if (qty > 0) {
      await prisma.stockMovement.create({
        data: { productId: row.id, type: "ADJUST", qtyMilli: M(qty), unitCostPaisa: paisa(costRs), reason: "Opening stock count", createdAt: daysAgo(30) },
      });
    }
  }

  // --- 10 products in the back office only --------------------------------------
  for (const p of BACK_OFFICE_ONLY) {
    const row = await prisma.product.create({
      data: {
        code: p.code,
        name: p.name,
        brandId: brandId.get(p.brand),
        model: p.model,
        categoryId: categoryId.get(p.dept),
        minStockMilli: M(p.min),
        latestCostPaisa: paisa(p.cost),
        storefrontDept: p.dept,
      },
    });
    await prisma.stockMovement.create({
      data: { productId: row.id, type: "ADJUST", qtyMilli: M(p.qty), unitCostPaisa: paisa(p.cost), reason: "Opening stock count", createdAt: daysAgo(30) },
    });
  }

  // --- A few website orders, so the online-orders queue has something in it -----
  const byCode = new Map(ONLINE.map((p) => [p.code, p]));
  const orders = [
    { ref: "ABS-2026-1001", status: "PENDING", fulfilment: "DELIVERY", payment: "COD", name: "Bilal Ahmed", phone: "03001112233", city: "Karachi", address: "Block 13-D, Gulshan-e-Iqbal", lines: [["PRD-0234", 1], ["PRD-0364", 2]], ago: 0 },
    { ref: "ABS-2026-1002", status: "CONFIRMED", fulfilment: "PICKUP", payment: "PAY_AT_PICKUP", name: "Usman Traders", phone: "03214445566", city: "Karachi", address: "", lines: [["PRD-0007", 2], ["PRD-0030", 6]], ago: 1 },
    { ref: "ABS-2026-1003", status: "DISPATCHED", fulfilment: "DELIVERY", payment: "BANK", name: "Sana Malik", phone: "03337778899", city: "Hyderabad", address: "Latifabad Unit 7", lines: [["PRD-0320", 1]], ago: 3 },
    { ref: "ABS-2026-1004", status: "COMPLETED", fulfilment: "DELIVERY", payment: "COD", name: "Hamza Qureshi", phone: "03452223344", city: "Karachi", address: "PECHS Block 2", lines: [["PRD-0015", 1], ["PRD-0039", 2]], ago: 8 },
  ] as const;
  const FLOW = ["PENDING", "CONFIRMED", "DISPATCHED", "COMPLETED"] as const;
  for (const o of orders) {
    const items = o.lines.map(([code, qty]) => {
      const p = byCode.get(code)!;
      return { productId: productIdByCode.get(code)!, name: `${p.brand} ${p.name}`, code, qty, unitPricePaisa: paisa(p.pricePkr ?? 0) };
    });
    const subtotal = items.reduce((t, i) => t + i.qty * i.unitPricePaisa, 0);
    const shipping = o.fulfilment === "PICKUP" || subtotal >= paisa(4999) ? 0 : paisa(350);
    const reached = FLOW.indexOf(o.status as (typeof FLOW)[number]);
    const steps = o.fulfilment === "PICKUP" && o.status === "CONFIRMED" ? ["PENDING", "CONFIRMED"] : FLOW.slice(0, reached + 1);
    await prisma.onlineOrder.create({
      data: {
        ref: o.ref, status: o.status, fulfilment: o.fulfilment, payment: o.payment,
        customerName: o.name, customerPhone: o.phone, city: o.city, address: o.address,
        subtotalPaisa: subtotal, shippingPaisa: shipping, totalPaisa: subtotal + shipping,
        createdAt: daysAgo(o.ago),
        items: { create: items },
        history: { create: steps.map((st, i) => ({ status: st, createdAt: new Date(daysAgo(o.ago).getTime() + i * 3_600_000) })) },
      },
    });
  }

  // --- Reviews: approved ones show on the website, one waits for moderation -----
  const reviews = [
    ["PRD-0381", "Kashif R.", "Karachi", 5, "Took off truck lug nuts easily", "Bought for the workshop. Strong, and the battery lasts a full day of tyre work.", "ABS-2026-1004", "APPROVED"],
    ["PRD-0234", "Ayesha K.", "Lahore", 4, "Light and handy", "Good for home jobs and furniture. Would like a second battery in the box.", null, "APPROVED"],
    ["PRD-0007", "Imran S.", "Karachi", 5, "Smooth speed control", "Variable speed helps a lot on thin sheet. Delivered in two days.", null, "APPROVED"],
    ["PRD-0320", "Farhan M.", "Hyderabad", 4, "Strong pressure", "Cleans the car porch fast. Hose could be longer.", "ABS-2026-1003", "PENDING"],
  ] as const;
  for (const [code, author, city, rating, title, body, orderRef, status] of reviews) {
    const productId = productIdByCode.get(code)!;
    // Verified only when that order really has this product, same rule as the website.
    const verified = orderRef
      ? (await prisma.onlineOrderItem.count({ where: { productId, order: { ref: orderRef } } })) > 0
      : false;
    await prisma.productReview.create({
      data: { productId, author, city, rating, title, body, orderRef, verified, status },
    });
  }

  const [products, online, stockRows, orderCount] = await Promise.all([
    prisma.product.count(),
    prisma.product.count({ where: { isOnline: true } }),
    prisma.stockMovement.count(),
    prisma.onlineOrder.count(),
  ]);
  console.log(`Done: ${products} products (${online} on the website), ${stockRows} opening stock rows, ${orderCount} website orders.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
