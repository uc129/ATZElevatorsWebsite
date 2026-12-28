/**
 * The website's calls to the ERP API. Server only: the key must never reach
 * the browser, so nothing here is called from a client component.
 *
 * Both settings live in Vercel (and .env.local): ERP_API_URL and
 * ERP_WEBSITE_KEY. While either is missing nothing is called, and the site
 * behaves as it did before it was connected.
 */
import { z } from "zod";
import { officeList } from "@/content/offices";

type ErpRequest = Omit<RequestInit, "headers" | "signal"> & {
  timeoutMs: number;
  headers?: Record<string, string>;
};

/** Calls the ERP, or returns null when it is not set up, not reachable or too slow. */
export async function callErp(path: string, { timeoutMs, headers, ...init }: ErpRequest) {
  const baseUrl = process.env.ERP_API_URL;
  const key = process.env.ERP_WEBSITE_KEY;
  if (!baseUrl || !key) return null;
  try {
    const response = await fetch(new URL(path, baseUrl), {
      ...init,
      headers: { ...headers, "X-Website-Key": key },
      signal: AbortSignal.timeout(timeoutMs),
    });
    // The status only: a refusal may describe what the visitor typed.
    if (!response.ok) console.error(`ERP ${path} answered ${response.status}`);
    return response;
  } catch (error) {
    console.error(`ERP ${path} failed: ${error instanceof Error ? error.name : "unknown"}`);
    return null;
  }
}

const regionsSchema = z.object({ regions: z.array(z.string().trim().min(1)).min(1) });

/** Shown until the ERP's list can be read, so the form always has cities to choose from. */
export const fallbackCities = officeList.map((office) => office.city);

/**
 * The cities on the enquiry form: the ERP's active regions, by name, so every
 * enquiry lands in a region. Kept for an hour, then refreshed in the
 * background; a failed read is not kept.
 */
export async function enquiryCities(): Promise<string[]> {
  const response = await callErp("/api/public/enquiries/regions", {
    timeoutMs: 3000,
    next: { revalidate: 3600 },
  });
  if (!response?.ok) return fallbackCities;
  const parsed = regionsSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data.regions : fallbackCities;
}
