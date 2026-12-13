-- Website reviews moderated in this software (2026-12-13): the reviewer's city,
-- and whether the order number they gave really includes the product.
ALTER TABLE "ProductReview" ADD COLUMN "city" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ProductReview" ADD COLUMN "verified" BOOLEAN NOT NULL DEFAULT false;

UPDATE "ProductReview" r SET "verified" = true
WHERE r."orderRef" IS NOT NULL AND EXISTS (
  SELECT 1 FROM "OnlineOrderItem" i JOIN "OnlineOrder" o ON o."id" = i."orderId"
  WHERE o."ref" = r."orderRef" AND i."productId" = r."productId" AND o."status" <> 'CANCELLED'
);

-- New page switch "onlineReviews": whoever can handle online orders today can
-- also check reviews. Adds only; a key already there is not repeated.
UPDATE "User" SET "permissions" = array_append("permissions", 'onlineReviews')
WHERE 'onlineOrders' = ANY("permissions") AND NOT ('onlineReviews' = ANY("permissions"));
