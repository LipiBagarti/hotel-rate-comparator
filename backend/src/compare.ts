import type { Hotel } from './types';

/**
 * Pure selection logic: pick the cheapest hotel across the two suppliers.
 *
 * Rules (from the brief):
 * - Cheapest price wins.
 * - Tie (both suppliers' cheapest have the same price): pick Supplier A
 *   deterministically.
 * - One supplier empty: use the available result.
 * - Both empty: return null (caller reports "No hotels found").
 *
 * This is a pure function with no I/O, so it is unit-tested directly.
 */
export function pickCheapest(aHotels: Hotel[], bHotels: Hotel[]): Hotel | null {
  const cheapestA = cheapestOf(aHotels);
  const cheapestB = cheapestOf(bHotels);

  if (!cheapestA && !cheapestB) return null;
  if (!cheapestA) return cheapestB;
  if (!cheapestB) return cheapestA;

  // Both have a cheapest: lower price wins; on a tie Supplier A wins.
  if (cheapestB.price < cheapestA.price) return cheapestB;
  return cheapestA;
}

function cheapestOf(hotels: Hotel[]): Hotel | null {
  if (hotels.length === 0) return null;
  let best = hotels[0];
  for (const h of hotels) {
    if (h.price < best.price) best = h;
  }
  return best;
}
