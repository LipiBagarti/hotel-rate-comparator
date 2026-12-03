/**
 * Shared types for the Hotel Rate Comparator.
 * A Hotel always carries which supplier it came from so the caller can
 * display the winning supplier and the workflow can tie-break deterministically.
 */

export type SupplierId = 'A' | 'B';

/** Scenario knob for the mock suppliers (query param `scenario`). */
export type SupplierScenario =
  | 'normal' // realistic prices + a small random delay (default)
  | 'delay' // respond after ~1s (still inside the 5s activity timeout)
  | 'slow' // respond after ~6s (exceeds the 5s activity timeout)
  | 'timeout' // never respond (request hangs; activity timeout fires)
  | 'empty' // return an empty hotel list
  | 'error' // HTTP 500
  | 'flaky2' // fail (HTTP 500) twice, then succeed
  | 'cheapA' // force Supplier A to be cheaper
  | 'cheapB'; // force Supplier B to be cheaper

export interface Hotel {
  hotelId: string;
  name: string;
  /** Price in INR (whole rupees). */
  price: number;
  supplier: SupplierId;
}

export interface SearchInput {
  city: string;
  /** YYYY-MM-DD */
  checkIn: string;
  /** YYYY-MM-DD */
  checkOut: string;
  /** Scenario override for Supplier A (defaults to 'normal'). */
  scenarioA?: SupplierScenario;
  /** Scenario override for Supplier B (defaults to 'normal'). */
  scenarioB?: SupplierScenario;
}

export interface SearchResult {
  /** The cheapest hotel found, if any. */
  hotel?: Hotel;
  /** Winning supplier ('A' | 'B'), present when a hotel was found. */
  supplier?: SupplierId;
  /** Human-readable outcome when no hotel is returned. */
  message?: string;
  /** True when the search was cancelled by the user. */
  cancelled?: boolean;
  /** Echo of the request, so the client can display it. */
  city: string;
  checkIn: string;
  checkOut: string;
}

/** What a single supplier call resolved to (used inside the workflow). */
export interface SupplierOutcome {
  supplier: SupplierId;
  ok: boolean;
  hotels: Hotel[];
  error?: string;
}
