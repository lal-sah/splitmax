import { describe, expect, it, vi } from "vitest";
import { postJson } from "@/lib/http";

const hang = () =>
  vi.fn((_url: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason))),
  );

describe("postJson", () => {
  it("returns the JSON body on success", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    await expect(postJson("/x", { a: 1 }, { fetchFn })).resolves.toEqual({ ok: 1 });
    expect(fetchFn).toHaveBeenCalledWith("/x", expect.objectContaining({ method: "POST", body: '{"a":1}' }));
  });

  it("throws the server's error message", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: "Too many requests" }), { status: 429 }));
    await expect(postJson("/x", {}, { fetchFn })).rejects.toThrow("Too many requests");
  });

  it("exposes the status and error code", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: "Expired", code: "QUOTE_STALE" }), { status: 409 }));
    await expect(postJson("/x", {}, { fetchFn })).rejects.toMatchObject({ status: 409, code: "QUOTE_STALE", message: "Expired" });
  });

  it("times out with a friendly message", async () => {
    await expect(postJson("/x", {}, { fetchFn: hang(), timeoutMs: 10 })).rejects.toThrow(/took too long/i);
  });

  it("reports network failures plainly", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(postJson("/x", {}, { fetchFn })).rejects.toThrow(/couldn't reach SplitMax/i);
  });
});
