"use server";

// Website reviews. Nothing a customer writes shows on the website until it is
// published here.

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { safeAction } from "@/lib/action-errors";
import { requirePermApi } from "@/lib/guards";
import { audit } from "@/lib/audit";
import type { ReviewStatus } from "@/generated/prisma/client";

type Result = { ok: true } | { ok: false; error: string };

const VERB: Record<ReviewStatus, string> = { APPROVED: "published", REJECTED: "hidden", PENDING: "sent back to waiting" };

export async function setReviewStatus(id: string, status: ReviewStatus): Promise<Result> {
  return safeAction(
    async () => {
      const user = await requirePermApi("onlineReviews");
      const review = await prisma.productReview.findUnique({
        where: { id },
        select: { id: true, title: true, product: { select: { code: true } } },
      });
      if (!review) return { ok: false, error: "That review no longer exists." };
      await prisma.productReview.update({ where: { id }, data: { status } });
      await audit(user, "website_review_status", "ProductReview", id, `${review.product.code} "${review.title}" ${VERB[status]}`);
      revalidatePath("/online-reviews");
      return { ok: true };
    },
    (error) => ({ ok: false, error })
  );
}
