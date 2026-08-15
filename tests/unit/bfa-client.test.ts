import { describe, expect, it, vi } from "vitest";
import { createBfaClient } from "../../src/server/bfa/client";
import type { BfaConfig } from "../../src/server/bfa/config";

const config: BfaConfig = {
  apiBaseUrl: "https://bfa.test/jobsuche-service",
  apiKey: "test-api-key",
  searchRegion: "Hamburg",
  requestDelayMs: 0,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("createBfaClient", () => {
  describe("searchJobs", () => {
    it("calls GET /pc/v6/jobs with wo/veroeffentlichtseit/page/size and the X-API-Key header, and parses ergebnisliste (live API shape, confirmed 2026-08-15)", async () => {
      const fixture = {
        ergebnisliste: [
          {
            referenznummer: "10000-1-S",
            firma: "Acme GmbH",
            kundennummerHash: "kh-1",
            stellenlokationen: [{ adresse: { ort: "Hamburg", plz: "20095" } }],
          },
        ],
        maxErgebnisse: 1,
      };
      const fetchImpl = vi.fn(
        async (_input: RequestInfo | URL, _init?: RequestInit) =>
          jsonResponse(200, fixture),
      );
      const client = createBfaClient(config, { fetch: fetchImpl });

      const result = await client.searchJobs({
        wo: "Hamburg",
        veroeffentlichtseit: 100,
        page: 1,
        size: 50,
      });

      expect(fetchImpl).toHaveBeenCalledTimes(1);
      const [url, init] = fetchImpl.mock.calls[0];
      const calledUrl = new URL(String(url));
      expect(calledUrl.origin + calledUrl.pathname).toBe(
        "https://bfa.test/jobsuche-service/pc/v6/jobs",
      );
      expect(calledUrl.searchParams.get("wo")).toBe("Hamburg");
      expect(calledUrl.searchParams.get("veroeffentlichtseit")).toBe("100");
      expect(calledUrl.searchParams.get("page")).toBe("1");
      expect(calledUrl.searchParams.get("size")).toBe("50");
      expect((init?.headers as Record<string, string>)["X-API-Key"]).toBe(
        "test-api-key",
      );

      expect(result.stellenangebote).toHaveLength(1);
      expect(result.stellenangebote[0]).toMatchObject({
        refnr: "10000-1-S",
        arbeitgeber: "Acme GmbH",
        kundennummerHash: "kh-1",
        arbeitsort: { ort: "Hamburg" },
      });
      expect(result.maxErgebnisse).toBe(1);
    });

    it("throws on a non-2xx response", async () => {
      const fetchImpl = vi.fn(async () => jsonResponse(500, {}));
      const client = createBfaClient(config, { fetch: fetchImpl });

      await expect(
        client.searchJobs({
          wo: "Hamburg",
          veroeffentlichtseit: 100,
          page: 1,
          size: 50,
        }),
      ).rejects.toThrow();
    });
  });

  describe("getJobDetails", () => {
    it("calls GET /pc/v4/jobdetails/{base64(refnr)} and parses the fields used downstream (live API shape, confirmed 2026-08-15)", async () => {
      const fixture = {
        stellenangebotsTitel: "Wissenschaftlicher Mitarbeiter (m/w/d)",
        datumErsteVeroeffentlichung: "2026-05-01",
        arbeitgeberKundennummerHash: "kh-1",
        referenznummer: "10000-1-S",
      };
      const fetchImpl = vi.fn(
        async (_input: RequestInfo | URL, _init?: RequestInit) =>
          jsonResponse(200, fixture),
      );
      const client = createBfaClient(config, { fetch: fetchImpl });

      const details = await client.getJobDetails("10000-1-S");

      const [url] = fetchImpl.mock.calls[0];
      expect(String(url)).toBe(
        `https://bfa.test/jobsuche-service/pc/v4/jobdetails/${Buffer.from("10000-1-S").toString("base64")}`,
      );
      expect(details.stellenangebotsTitel).toBe(
        "Wissenschaftlicher Mitarbeiter (m/w/d)",
      );
      expect(details.ersteVeroeffentlichungsdatum).toBe("2026-05-01");
      expect(details.arbeitgeberKundennummerHash).toBe("kh-1");
      expect(details.refnr).toBe("10000-1-S");
    });

    it("throws on a non-2xx response", async () => {
      const fetchImpl = vi.fn(async () => jsonResponse(404, {}));
      const client = createBfaClient(config, { fetch: fetchImpl });

      await expect(client.getJobDetails("missing")).rejects.toThrow();
    });
  });

  describe("getEmployerLogo", () => {
    it("returns null on a 404 without throwing", async () => {
      const fetchImpl = vi.fn(
        async () => new Response(null, { status: 404 }),
      );
      const client = createBfaClient(config, { fetch: fetchImpl });

      await expect(client.getEmployerLogo("kh-1")).resolves.toBeNull();
    });

    it("returns a Buffer on 200", async () => {
      const bytes = new Uint8Array([1, 2, 3, 4]);
      const fetchImpl = vi.fn(
        async () =>
          new Response(bytes, {
            status: 200,
            headers: { "Content-Type": "image/png" },
          }),
      );
      const client = createBfaClient(config, { fetch: fetchImpl });

      const logo = await client.getEmployerLogo("kh-1");

      expect(Buffer.isBuffer(logo)).toBe(true);
      expect(Array.from(logo as Buffer)).toEqual([1, 2, 3, 4]);
    });

    it("returns null (logged, not thrown) on any other non-2xx", async () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const fetchImpl = vi.fn(
        async () => new Response(null, { status: 500 }),
      );
      const client = createBfaClient(config, { fetch: fetchImpl });

      await expect(client.getEmployerLogo("kh-1")).resolves.toBeNull();
      expect(warnSpy).toHaveBeenCalled();

      warnSpy.mockRestore();
    });
  });
});
