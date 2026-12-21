/** Spec 003 (FR-016): JSON POST with a timeout and plain-language errors. Client-safe. */

export const REQUEST_TIMEOUT_MS = 15_000;

/** A failed response, with its HTTP status and the server's error code (e.g. "QUOTE_STALE"). */
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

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
  if (!res.ok) throw new HttpError(json.error ?? `Something went wrong (error ${res.status}). Try again.`, res.status, json.code);
  return json as T;
}
