/** Spec 003 (FR-016): JSON POST with a timeout and plain-language errors. Client-safe. */

export const REQUEST_TIMEOUT_MS = 15_000;

export async function postJson<T>(
  url: string,
  body: unknown,
  { timeoutMs = REQUEST_TIMEOUT_MS, fetchFn = fetch }: { timeoutMs?: number; fetchFn?: typeof fetch } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new Error("This took too long. Check your connection and try again.");
    throw new Error("We couldn't reach SplitMax. Check your connection and try again.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Something went wrong (error ${res.status}). Try again.`);
  return json as T;
}
