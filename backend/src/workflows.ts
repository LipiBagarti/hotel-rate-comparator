import { ActivityFailure, CancelledFailure, proxyActivities } from '@temporalio/workflow';
import type * as activities from './activities';
import { pickCheapest } from './compare';
import type { Hotel, SearchInput, SearchResult, SupplierId, SupplierOutcome } from './types';

/**
 * Workflow: fetch from both suppliers IN PARALLEL, pick the cheapest.
 *
 * Activity options:
 * - startToCloseTimeout '5 seconds': a supplier slower than 5 s is timed out
 *   by Temporal (its activity is cancelled) and the workflow proceeds with
 *   the other supplier's result.
 * - scheduleToCloseTimeout '8 seconds': bounds the TOTAL time for an
 *   activity including retries, so a slow supplier cannot stall the
 *   workflow for 3 x 5 s of retried timeouts.
 * - retry maximumAttempts 3: a supplier that fails twice and then succeeds
 *   still succeeds (the retries happen inside Temporal; the workflow only
 *   sees the final outcome).
 */
const { fetchSupplierA, fetchSupplierB } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  scheduleToCloseTimeout: '8 seconds',
  retry: {
    maximumAttempts: 3,
    initialInterval: '200 milliseconds',
    backoffCoefficient: 2,
  },
});

export async function searchHotels(input: SearchInput): Promise<SearchResult> {
  const base = { city: input.city, checkIn: input.checkIn, checkOut: input.checkOut };
  try {
    // Both suppliers in parallel; each outcome is captured independently so
    // one supplier failing never prevents the other from being used.
    const [a, b] = await Promise.all([
      callSupplier('A', () => fetchSupplierA(input)),
      callSupplier('B', () => fetchSupplierB(input)),
    ]);

    if (!a.ok && !b.ok) {
      throw new Error(`Both suppliers failed (A: ${a.error}; B: ${b.error})`);
    }

    const cheapest = pickCheapest(a.ok ? a.hotels : [], b.ok ? b.hotels : []);
    if (!cheapest) {
      return { ...base, message: 'No hotels found' };
    }
    return { ...base, hotel: cheapest, supplier: cheapest.supplier };
  } catch (err) {
    // User cancelled mid-way: stop gracefully instead of failing.
    if (isCancellation(err)) {
      return { ...base, cancelled: true, message: 'Search was cancelled' };
    }
    throw err;
  }
}

async function callSupplier(
  supplier: SupplierId,
  fn: () => Promise<Hotel[]>,
): Promise<SupplierOutcome> {
  try {
    const hotels = await fn();
    return { supplier, ok: true, hotels };
  } catch (err) {
    // Do NOT swallow workflow cancellation: if the user cancelled the
    // search, the CancelledFailure must propagate to the workflow's outer
    // catch so it can stop gracefully instead of being reported as a
    // supplier failure. (An activity cancelled because its workflow was
    // cancelled surfaces as a CancelledFailure, directly or as the cause
    // of an ActivityFailure.)
    if (isCancellation(err)) throw err;
    return {
      supplier,
      ok: false,
      hotels: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** True when the error is (or wraps) a workflow cancellation. */
function isCancellation(err: unknown): boolean {
  if (err instanceof CancelledFailure) return true;
  if (err instanceof ActivityFailure && err.cause instanceof CancelledFailure) return true;
  return false;
}
