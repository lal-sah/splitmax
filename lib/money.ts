export const fmtUsd = (cents: number): string =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Plain number string for copy-to-clipboard, e.g. "2500.00". */
export const plainUsd = (cents: number): string => (cents / 100).toFixed(2);

export const fmtPct = (pct: number, digits = 2): string => `${pct.toFixed(digits)}%`;

export const toCents = (dollars: number): number => Math.round(dollars * 100);

/** Round a rate to 4 decimals so 3 * 1.1 + 3 is 6.3, not 6.300000000000001. */
export const cleanRate = (r: number): number => Math.round(r * 10000) / 10000;

export const rewardCents = (amountCents: number, ratePct: number): number =>
  Math.round((amountCents * cleanRate(ratePct)) / 100);
