// The website's nine departments (abs-store-connected/src/data/business.ts).
// A product must be in one of these to appear on the website.
export const STOREFRONT_DEPARTMENTS = [
  { slug: "cordless-tools", name: "Cordless Tools" },
  { slug: "power-tools", name: "Power Tools" },
  { slug: "hand-tools", name: "Hand Tools" },
  { slug: "tool-sets-kits", name: "Tool Sets & Kits" },
  { slug: "welding-heavy", name: "Welding & Heavy Machines" },
  { slug: "washers-vacuums", name: "Pressure Washers & Vacuums" },
  { slug: "air-pneumatic", name: "Air & Pneumatic" },
  { slug: "measuring-layout", name: "Measuring & Layout" },
  { slug: "workshop-storage", name: "Workshop, Garden & Safety" },
] as const;

export const DEPARTMENT_SLUGS: string[] = STOREFRONT_DEPARTMENTS.map((d) => d.slug);

export function departmentName(slug: string | null | undefined): string | null {
  return STOREFRONT_DEPARTMENTS.find((d) => d.slug === slug)?.name ?? null;
}

/** "INGCO Cordless Drill 20V" + "CDLI2002" -> "ingco-cordless-drill-20v-cdli2002" */
export function makeSlug(...parts: Array<string | null | undefined>): string {
  return parts
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

/**
 * Photos are stored as the website will use them: a full https:// link, or a path
 * like /assets/img/... served by the website itself. For previews here, the second
 * kind is resolved against STOREFRONT_PUBLIC_URL (server-side only).
 */
export function previewUrl(src: string | undefined, site: string | undefined): string | null {
  if (!src) return null;
  if (/^https:\/\//.test(src)) return src;
  if (src.startsWith("/") && site) return `${site.replace(/\/$/, "")}${src}`;
  return null;
}
