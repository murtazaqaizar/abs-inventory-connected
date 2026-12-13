import { OrderInputError, listApprovedReviews, storefrontKeyOk, submitStorefrontReview, unauthorized } from "@/lib/storefront";

// Published reviews of one product: GET ?code=PRD-0381
export async function GET(req: Request) {
  if (!storefrontKeyOk(req)) return unauthorized();
  const code = new URL(req.url).searchParams.get("code");
  return Response.json({ reviews: await listApprovedReviews(code) }, { headers: { "Cache-Control": "no-store" } });
}

// A customer wrote a review. It waits in Website reviews until staff publish it.
export async function POST(req: Request) {
  if (!storefrontKeyOk(req)) return unauthorized();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }
  try {
    await submitStorefrontReview(body);
    return Response.json({ ok: true }, { status: 201 });
  } catch (e) {
    if (e instanceof OrderInputError) return Response.json({ error: e.message }, { status: 422 });
    console.error("storefront review failed", e);
    return Response.json({ error: "Could not save the review." }, { status: 500 });
  }
}
