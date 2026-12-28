import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEnquiry } from "@/app/actions/enquiry";
import {
  enquirySchema,
  enquiryWhatsappUrl,
  parseEnquiryDefaults,
  quoteHrefWith,
  startingValues,
  visitorCityFrom,
  enquiryMessage,
  liftTypeOptions,
  needOptions,
  sourcePathFrom,
} from "@/lib/enquiry";
import { enquiryCities, fallbackCities } from "@/lib/erp";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ referer: "https://atz.example/lifts/hospital?from=menu" }),
}));

const valid = {
  need: "new",
  liftType: "passenger",
  floors: "5",
  city: "Patna",
  name: "Test Visitor",
  phone: "98765 43210",
  message: "",
};

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}

describe("enquirySchema", () => {
  it.each(["9876543210", "98765 43210", "+91 98765 43210", "09876543210", "98765-43210"])(
    "accepts the mobile number %s and keeps the last 10 digits",
    (phone) => {
      const result = enquirySchema.safeParse({ ...valid, phone });
      expect(result.success && result.data.phone).toBe("9876543210");
    },
  );

  it.each(["12345", "5876543210", "98765432101", "abcdefghij"])("rejects %s", (phone) => {
    expect(enquirySchema.safeParse({ ...valid, phone }).success).toBe(false);
  });

  it("allows floors to be left empty but not out of range", () => {
    expect(enquirySchema.safeParse({ ...valid, floors: "" }).success).toBe(true);
    expect(enquirySchema.safeParse({ ...valid, floors: "1" }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, floors: "61" }).success).toBe(false);
  });
});

describe("enquiryWhatsappUrl", () => {
  it("writes the enquiry to the sales number", () => {
    const parsed = enquirySchema.parse(valid);
    const url = new URL(enquiryWhatsappUrl(parsed));
    expect(url.origin + url.pathname).toBe("https://wa.me/917257001413");
    const text = url.searchParams.get("text") ?? "";
    expect(text).toContain("Need: New lift installation");
    expect(text).toContain("Floors: 5");
    expect(text).toContain("Mobile: 9876543210");
    expect(text).not.toContain("Note:");
  });
});

/** Stands in for the ERP: the settings are present and every call gets this answer. */
function erpAnswers(answer: () => Promise<Response>) {
  vi.stubEnv("ERP_API_URL", "https://erp.example/");
  vi.stubEnv("ERP_WEBSITE_KEY", "test-key");
  const fetchMock = vi.fn((url: URL, init: RequestInit) => {
    void url;
    void init;
    return answer();
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubEnv("ERP_API_URL", "");
  vi.stubEnv("ERP_WEBSITE_KEY", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sending to the ERP", () => {
  const key = "2f0c6a4e-9b1d-4f7a-8c55-0d3e2a1b7c90";

  it("sends the ERP's field names and shows its reference", async () => {
    const fetchMock = erpAnswers(async () =>
      Response.json({ reference: "ENQ/00042", replayed: false }, { status: 201 }),
    );
    const state = await sendEnquiry({ status: "idle" }, form({ ...valid, idempotencyKey: key }));

    expect(state).toMatchObject({ status: "sent", delivered: true, reference: "ENQ/00042" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://erp.example/api/public/enquiries");
    expect(new Headers(init.headers).get("X-Website-Key")).toBe("test-key");
    expect(JSON.parse(String(init.body))).toEqual({
      need: "new",
      liftType: "passenger",
      floors: 5,
      city: "Patna",
      name: "Test Visitor",
      mobile: "9876543210",
      sourcePath: "/lifts/hospital?from=menu",
      idempotencyKey: key,
    });
  });

  it("makes a key when the form had none", async () => {
    const fetchMock = erpAnswers(async () => Response.json({ reference: "ENQ/00001" }));
    await sendEnquiry({ status: "idle" }, form({ ...valid, idempotencyKey: "" }));
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1].body)) as Record<string, string>;
    expect(body.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([
    ["refuses it", async () => Response.json({ errorCode: "UNAUTHORIZED" }, { status: 401 })],
    ["answers something else", async () => new Response("<html>", { status: 200 })],
    ["times out", async () => Promise.reject(new DOMException("slow", "TimeoutError"))],
  ])("offers WhatsApp, and logs no personal details, when the ERP %s", async (_case, answer) => {
    erpAnswers(answer);
    const state = await sendEnquiry({ status: "idle" }, form(valid));
    expect(state).toMatchObject({ status: "sent", delivered: false });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/9876543210|Visitor/);
  });

  it("reads the page from the referer, and nothing from a bad one", () => {
    expect(sourcePathFrom("https://atz.example/quote?need=new")).toBe("/quote?need=new");
    expect(sourcePathFrom("nonsense")).toBeUndefined();
    expect(sourcePathFrom(null)).toBeUndefined();
  });
});

describe("enquiryCities", () => {
  it("offers the ERP's regions", async () => {
    erpAnswers(async () => Response.json({ regions: ["Patna", "Jamshedpur"] }));
    expect(await enquiryCities()).toEqual(["Patna", "Jamshedpur"]);
  });

  it("offers our offices when the ERP is not set up, has no list or sends an empty one", async () => {
    expect(await enquiryCities()).toEqual(fallbackCities);
    erpAnswers(async () => new Response(null, { status: 404 }));
    expect(await enquiryCities()).toEqual(fallbackCities);
    erpAnswers(async () => Response.json({ regions: [] }));
    expect(await enquiryCities()).toEqual(fallbackCities);
  });
});

describe("sendEnquiry", () => {
  it("returns field errors and the typed values when invalid", async () => {
    const state = await sendEnquiry({ status: "idle" }, form({ ...valid, need: "", phone: "1" }));
    expect(state.status).toBe("invalid");
    if (state.status !== "invalid") return;
    expect(Object.keys(state.errors).sort()).toEqual(["need", "phone"]);
    expect(state.values.name).toBe("Test Visitor");
    expect(state.attempt).toBeTruthy();
  });

  it("asks for a city", async () => {
    const state = await sendEnquiry({ status: "idle" }, form({ ...valid, city: "" }));
    expect(state.status === "invalid" && Object.keys(state.errors)).toEqual(["city"]);
  });

  it("offers WhatsApp when the ERP is not set up", async () => {
    const state = await sendEnquiry({ status: "idle" }, form(valid));
    expect(state).toMatchObject({ status: "sent", delivered: false, name: "Test" });
  });

  it("ignores bots that fill the hidden field", async () => {
    const state = await sendEnquiry({ status: "idle" }, form({ ...valid, company: "Spam Ltd" }));
    expect(state.status).toBe("idle");
  });
});

describe("pre-filled enquiries", () => {
  it("keeps only valid pre-fill values, and never name or mobile", () => {
    expect(
      parseEnquiryDefaults({
        need: "modernise",
        liftType: "rocket",
        floors: ["8", "9"],
        city: "  Ranchi ",
        message: "",
        name: "Someone",
        phone: "9876543210",
      }),
    ).toEqual({ need: "modernise", floors: "8", city: "Ranchi" });
    expect(parseEnquiryDefaults({ floors: "1" })).toEqual({});
  });

  it("builds the /quote link from defaults, skipping empty ones", () => {
    expect(quoteHrefWith()).toBe("/quote");
    expect(quoteHrefWith({ need: "new", city: "" })).toBe("/quote?need=new");
    const href = quoteHrefWith({ liftType: "home", message: "Line one\nLine two" });
    expect(
      parseEnquiryDefaults(Object.fromEntries(new URL(href, "http://x").searchParams)),
    ).toEqual({ liftType: "home", message: "Line one\nLine two" });
  });
});

describe("starting values", () => {
  it("starts with six floors and a message in the visitor's voice", () => {
    expect(startingValues()).toEqual({
      floors: "6",
      message:
        "Hi, I'd like to talk about a lift for our building. Could you please get in touch soon?\nThanks!",
    });
    expect(startingValues({ need: "new", liftType: "home" }).message).toBe(
      "Hi, I'd like to talk about installing a home lift at our building. Could you please contact me to arrange a site visit?\nThanks!",
    );
    expect(startingValues({ need: "message-wins", message: "My own words" }).message).toBe(
      "My own words",
    );
  });

  it("writes a message for every need and lift type, without selling phrases", () => {
    expect(enquiryMessage({ need: "modernise", liftType: "mrl", place: "office" })).toBe(
      "Hi, I'd like to talk about upgrading the machine-room-less lift at our office. Could you please get in touch soon?\nThanks!",
    );
    expect(enquiryMessage({ need: "repair", liftType: "unsure" })).toBe(
      "Hi, the lift at our building needs a repair. Could someone from your team please get in touch as soon as possible?\nThanks!",
    );
    for (const need of [...needOptions.map((o) => o.value), undefined])
      for (const liftType of liftTypeOptions.map((o) => o.value)) {
        const message = enquiryMessage({ need, liftType });
        expect(message).toMatch(/^Hi, /);
        expect(message).toMatch(/\nThanks!$/);
        expect(message).not.toMatch(/free|survey|ATZ/i);
        expect(enquirySchema.shape.message.safeParse(message).success).toBe(true);
      }
  });

  it("uses the visitor's city unless the page knows one, and ignores empty values", () => {
    expect(startingValues({}, "Gaya").city).toBe("Gaya");
    expect(startingValues({ city: "Kolkata", floors: "" }, "Gaya")).toMatchObject({
      city: "Kolkata",
      floors: "6",
    });
  });

  it("reads the visitor's city from Vercel's header, and nothing else", () => {
    const h = (value?: string) => new Headers(value ? { "x-vercel-ip-city": value } : {});
    expect(visitorCityFrom(h("Patna"))).toBe("Patna");
    expect(visitorCityFrom(h("New%20Delhi"))).toBe("New Delhi");
    expect(visitorCityFrom(h("<script>"))).toBeUndefined();
    expect(visitorCityFrom(h())).toBeUndefined();
  });
});
