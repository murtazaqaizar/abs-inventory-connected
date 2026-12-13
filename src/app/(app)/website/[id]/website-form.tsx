"use client";

import { startTransition, useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, FieldError, Input, Label, Panel, Select, inputClass, numInputClass } from "@/components/ui";
import { STOREFRONT_DEPARTMENTS, makeSlug } from "@/lib/storefront-departments";
import { saveWebsiteDetails, type WebsiteResult } from "../actions";

export type WebsiteInitial = {
  id: string;
  label: string; // brand + name, for the suggested web address
  model: string | null;
  isOnline: boolean;
  isQuoteOnly: boolean;
  storefrontFeatured: boolean;
  storefrontDept: string | null;
  storefrontSlug: string | null;
  retailPriceRs: number | null;
  compareAtPriceRs: number | null;
  storefrontSummary: string | null;
  storefrontSpecs: string[];
  storefrontImages: string[];
};

const textareaClass = `${inputClass} h-auto min-h-[96px] py-2.5 leading-relaxed`;

export function WebsiteForm({ initial, previews }: { initial: WebsiteInitial; previews: (string | null)[] }) {
  const router = useRouter();
  const [quote, setQuote] = useState(initial.isQuoteOnly);
  const [saved, setSaved] = useState(false);
  const [state, formAction, pending] = useActionState(async (_prev: WebsiteResult | null, fd: FormData) => {
    const res = await saveWebsiteDetails(fd);
    setSaved(res.ok);
    if (res.ok) router.refresh();
    return res;
  }, null);
  const err = (field: string) => (state && !state.ok && state.field === field ? state.error : null);
  const suggested = makeSlug(initial.label, initial.model);

  return (
    <Panel pad className="max-w-3xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => formAction(fd));
        }}
        onChange={() => setSaved(false)}
        className="space-y-6"
      >
        <input type="hidden" name="productId" value={initial.id} />

        <fieldset className="space-y-3">
          <legend className="mb-2 text-[15px] font-semibold">Listing</legend>
          <label className="flex items-start gap-3 text-[15px]">
            <input type="checkbox" name="isOnline" defaultChecked={initial.isOnline} className="mt-1 h-4 w-4 accent-[var(--color-accent)]" />
            <span>
              Show this product on the website
              <span className="block text-[13px] text-ink-muted">Needs a department, a web address, and a price or quote-only.</span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-[15px]">
            <input type="checkbox" name="storefrontFeatured" defaultChecked={initial.storefrontFeatured} className="mt-1 h-4 w-4 accent-[var(--color-accent)]" />
            <span>
              Feature it
              <span className="block text-[13px] text-ink-muted">Featured products come first in lists.</span>
            </span>
          </label>
        </fieldset>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="storefrontDept">Website department</Label>
            <Select id="storefrontDept" name="storefrontDept" defaultValue={initial.storefrontDept ?? ""}>
              <option value="">Not set</option>
              {STOREFRONT_DEPARTMENTS.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="storefrontSlug">Web address</Label>
            <Input
              id="storefrontSlug"
              name="storefrontSlug"
              defaultValue={initial.storefrontSlug ?? ""}
              placeholder={suggested}
              aria-describedby="slug-hint"
              aria-invalid={!!err("storefrontSlug")}
              className="font-mono text-[14px]"
            />
            <p id="slug-hint" className="mt-1.5 text-[13px] text-ink-muted">
              Leave blank to use {suggested ? <span className="font-mono">{suggested}</span> : "the product name"}.
            </p>
            {err("storefrontSlug") && <FieldError>{err("storefrontSlug")}</FieldError>}
          </div>
        </div>

        <fieldset className="space-y-4">
          <legend className="mb-2 text-[15px] font-semibold">Price on the website</legend>
          <label className="flex items-start gap-3 text-[15px]">
            <input
              type="checkbox"
              name="isQuoteOnly"
              checked={quote}
              onChange={(e) => setQuote(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--color-accent)]"
            />
            <span>
              Quote only
              <span className="block text-[13px] text-ink-muted">No price shown. Customers ask for a quote on WhatsApp instead of adding to cart.</span>
            </span>
          </label>
          {!quote && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="retailPriceRs">Website price (Rs)</Label>
                <input
                  id="retailPriceRs"
                  name="retailPriceRs"
                  inputMode="decimal"
                  defaultValue={initial.retailPriceRs ?? ""}
                  aria-invalid={!!err("retailPriceRs")}
                  className={numInputClass}
                />
                {err("retailPriceRs") && <FieldError>{err("retailPriceRs")}</FieldError>}
              </div>
              <div>
                <Label htmlFor="compareAtPriceRs">Was (Rs), for a sale badge</Label>
                <input
                  id="compareAtPriceRs"
                  name="compareAtPriceRs"
                  inputMode="decimal"
                  defaultValue={initial.compareAtPriceRs ?? ""}
                  aria-describedby="was-hint"
                  aria-invalid={!!err("compareAtPriceRs")}
                  className={numInputClass}
                />
                <p id="was-hint" className="mt-1.5 text-[13px] text-ink-muted">Optional. Must be higher than the website price.</p>
                {err("compareAtPriceRs") && <FieldError>{err("compareAtPriceRs")}</FieldError>}
              </div>
            </div>
          )}
        </fieldset>

        <div>
          <Label htmlFor="storefrontSummary">Description</Label>
          <textarea
            id="storefrontSummary"
            name="storefrontSummary"
            defaultValue={initial.storefrontSummary ?? ""}
            maxLength={400}
            rows={3}
            className={textareaClass}
          />
        </div>

        <div>
          <Label htmlFor="storefrontSpecs">Key specs, one per line</Label>
          <textarea
            id="storefrontSpecs"
            name="storefrontSpecs"
            defaultValue={initial.storefrontSpecs.join("\n")}
            rows={4}
            aria-invalid={!!err("storefrontSpecs")}
            className={textareaClass}
          />
          {err("storefrontSpecs") && <FieldError>{err("storefrontSpecs")}</FieldError>}
        </div>

        <div>
          <Label htmlFor="storefrontImages">Photo links, one per line, main photo first</Label>
          <textarea
            id="storefrontImages"
            name="storefrontImages"
            defaultValue={initial.storefrontImages.join("\n")}
            rows={3}
            aria-describedby="photos-hint"
            aria-invalid={!!err("storefrontImages")}
            className={`${textareaClass} font-mono text-[13px]`}
          />
          <p id="photos-hint" className="mt-1.5 text-[13px] text-ink-muted">
            Paste https:// links to photos. Up to 8.
          </p>
          {err("storefrontImages") && <FieldError>{err("storefrontImages")}</FieldError>}
          {previews.some(Boolean) && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Current photos">
              {previews.map((src, i) =>
                src ? (
                  <li key={i}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`Photo ${i + 1}`} className="h-20 w-20 rounded-control border border-line object-cover" />
                  </li>
                ) : null
              )}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save website details"}
          </Button>
          <p role="status" className="text-[14px]">
            {state && !state.ok && !state.field ? <span className="text-bad">{state.error}</span> : null}
            {state && !state.ok && state.field ? <span className="text-bad">Check the highlighted field.</span> : null}
            {saved ? <span className="text-ok">Saved. The website shows it on its next page load.</span> : null}
          </p>
        </div>
      </form>
    </Panel>
  );
}
