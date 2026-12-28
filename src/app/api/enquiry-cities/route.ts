import { visitorCityFrom } from "@/lib/enquiry";
import { enquiryCities } from "@/lib/erp";

/**
 * What the quote drawer needs to know about cities: the ones to choose from
 * (from the ERP) and the visitor's approximate city, from the header Vercel
 * adds (worked out from the internet address). Reading the request keeps
 * this per request (Next 16 Route Handlers); the visitor's city is never
 * cached or stored.
 */
export async function GET(request: Request) {
  return Response.json(
    { cities: await enquiryCities(), visitorCity: visitorCityFrom(request.headers) ?? null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
