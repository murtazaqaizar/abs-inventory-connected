"use server";

// Website controls (connected storefront, 2026-12-13). These change only what the
// website shows: never stock, cost or anything on a bill. The storefront reads the
// catalogue fresh on every page view, so a change shows on its next load.

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { safeAction } from "@/lib/action-errors";
import { requirePermApi } from "@/lib/guards";
import { audit } from "@/lib/audit";
import { rupeesToPaisa } from "@/lib/money";
import { DEPARTMENT_SLUGS, makeSlug } from "@/lib/storefront-departments";

export type WebsiteResult = { ok: true } | { ok: false; error: string; field?: string };

/** What a product needs before it may go on the website. */
function missingForOnline(p: {
  storefrontSlug: string | null;
  storefrontDept: string | null;
  isQuoteOnly: boolean;
  retailPricePaisa: number | null;
}): string | null {
  if (!p.storefrontDept) return "Pick a website department first.";
  if (!p.storefrontSlug) return "Give it a web address first.";
  if (!p.isQuoteOnly && !p.retailPricePaisa) return "Set a website price, or mark it quote-only.";
  return null;
}

export async function setProductOnline(productId: string, online: boolean): Promise<WebsiteResult> {
  return safeAction(
    async () => {
      const user = await requirePermApi("website");
      const p = await prisma.product.findUnique({ where: { id: productId } });
      if (!p) return { ok: false, error: "That product no longer exists." };
      if (online) {
        const missing = missingForOnline(p);
        if (missing) return { ok: false, error: `${missing} Open Edit to fill it in.` };
        if (!p.active) return { ok: false, error: "This product is hidden in the shop. Bring it back first." };
      }
      await prisma.product.update({ where: { id: p.id }, data: { isOnline: online } });
      await audit(user, online ? "website_publish" : "website_unpublish", "Product", p.id, `${p.code} ${online ? "put on" : "taken off"} the website`);
      revalidatePath("/website");
      revalidatePath(`/website/${p.id}`);
      return { ok: true };
    },
    (error) => ({ ok: false, error })
  );
}

const rupees = z
  .string()
  .optional()
  .transform((s) => (s && s.trim() ? Number(s.replace(/,/g, "")) : null))
  .refine((n) => n === null || (Number.isFinite(n) && n > 0 && n < 100_000_000), "Enter a price in rupees, more than 0");

const lines = (max: number, maxLen: number, label: string) =>
  z
    .string()
    .optional()
    .transform((s) => (s ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
    .refine((a) => a.length <= max, `Up to ${max} ${label}`)
    .refine((a) => a.every((l) => l.length <= maxLen), `Keep each of the ${label} under ${maxLen} characters`);

const schema = z.object({
  productId: z.string().min(1),
  isOnline: z.literal("on").optional(),
  isQuoteOnly: z.literal("on").optional(),
  storefrontFeatured: z.literal("on").optional(),
  storefrontDept: z.string().optional(),
  storefrontSlug: z.string().optional(),
  retailPriceRs: rupees,
  compareAtPriceRs: rupees,
  storefrontSummary: z.string().max(400, "Keep the description under 400 characters").optional(),
  storefrontSpecs: lines(8, 80, "key specs"),
  storefrontImages: lines(8, 500, "photo links").refine(
    (a) => a.every((u) => /^https:\/\/\S+$/.test(u) || /^\/[\w./-]+$/.test(u)),
    "Each photo link must start with https:// (or / for the site's own images)"
  ),
});

export async function saveWebsiteDetails(formData: FormData): Promise<WebsiteResult> {
  return safeAction(
    async () => {
      const user = await requirePermApi("website");
      const parsed = schema.safeParse(Object.fromEntries(formData));
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return { ok: false, error: issue?.message ?? "Check the form.", field: String(issue?.path[0] ?? "") };
      }
      const d = parsed.data;
      const product = await prisma.product.findUnique({
        where: { id: d.productId },
        include: { brand: { select: { name: true } } },
      });
      if (!product) return { ok: false, error: "That product no longer exists." };

      const dept = d.storefrontDept && DEPARTMENT_SLUGS.includes(d.storefrontDept) ? d.storefrontDept : null;
      const slug = makeSlug(d.storefrontSlug) || makeSlug(product.brand?.name, product.name, product.model);
      const quote = d.isQuoteOnly === "on";
      const price = quote ? null : d.retailPriceRs;
      const was = quote ? null : d.compareAtPriceRs;
      if (was !== null && (price === null || was <= price)) {
        return { ok: false, error: "The 'was' price must be higher than the website price.", field: "compareAtPriceRs" };
      }
      const data = {
        isQuoteOnly: quote,
        storefrontFeatured: d.storefrontFeatured === "on",
        storefrontDept: dept,
        storefrontSlug: slug,
        retailPricePaisa: price === null ? null : rupeesToPaisa(price),
        compareAtPricePaisa: was === null ? null : rupeesToPaisa(was),
        storefrontSummary: d.storefrontSummary?.trim() || null,
        storefrontSpecs: d.storefrontSpecs,
        storefrontImages: d.storefrontImages,
      };
      const online = d.isOnline === "on";
      if (online) {
        const missing = missingForOnline({ ...data, storefrontSlug: slug });
        if (missing) return { ok: false, error: missing };
      }
      const clash = await prisma.product.findFirst({
        where: { storefrontSlug: slug, NOT: { id: product.id } },
        select: { code: true },
      });
      if (clash) return { ok: false, error: `${clash.code} already uses that web address. Change it.`, field: "storefrontSlug" };

      await prisma.product.update({ where: { id: product.id }, data: { ...data, isOnline: online } });
      await audit(user, "website_edit", "Product", product.id, `${product.code} website details saved${online ? " (on the website)" : ""}`);
      revalidatePath("/website");
      revalidatePath(`/website/${product.id}`);
      return { ok: true };
    },
    (error) => ({ ok: false, error })
  );
}
