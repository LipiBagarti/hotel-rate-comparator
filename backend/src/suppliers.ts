import type { Hotel, SupplierId, SupplierScenario } from './types';

/**
 * Mock supplier catalogue + scenario behaviour.
 *
 * The data is deterministic per city so the happy path is reproducible.
 * The `scenario` knob (query param `scenario`) controls the behaviour:
 * - normal  : realistic prices + a small random delay (50–250 ms)
 * - delay   : respond after ~1 s (still inside the 5 s activity timeout)
 * - slow    : respond after ~6 s (exceeds the 5 s activity timeout)
 * - timeout : never respond — the HTTP request hangs and the activity
 *             startToCloseTimeout (5 s) fires
 * - empty   : return an empty hotel list
 * - error   : HTTP 500
 * - flaky2  : HTTP 500 twice, then succeed (per supplier+city key)
 * - cheapA  : force Supplier A to be cheaper
 * - cheapB  : force Supplier B to be cheaper
 *
 * By default (no scenario) suppliers return normal prices and do NOT fail
 * randomly, so the happy path always works.
 */

export interface SupplierResponse {
  hotels: Hotel[];
  /** Milliseconds to wait before responding. */
  delayMs: number;
  /** If true, never respond (the request hangs). */
  hang: boolean;
  /** If true, respond with HTTP 500. */
  error: boolean;
}

/** Fixed catalogue for well-known cities: [hotelId, name, priceA, priceB]. */
const CATALOGUE: Record<string, Array<[string, string, number, number]>> = {
  goa: [
    ['GOA-1', 'Seaside Resort', 4200, 4500],
    ['GOA-2', 'Palm Grove', 3800, 3600],
  ],
  mumbai: [
    ['MUM-1', 'City Centre Inn', 5200, 5500],
    ['MUM-2', 'Harbour View', 6100, 5900],
  ],
  delhi: [
    ['DEL-1', 'Capital Suites', 4800, 4600],
    ['DEL-2', 'Garden Court', 3900, 4100],
  ],
  jaipur: [
    ['JAI-1', 'Pink City Palace', 3500, 3700],
    ['JAI-2', 'Heritage Haveli', 2900, 3100],
  ],
  bangalore: [
    ['BLR-1', 'Tech Park Inn', 4400, 4200],
    ['BLR-2', 'Lakeside Stay', 3700, 3900],
  ],
};

/** Flaky counters: key `${supplier}:${city}` -> failures served so far. */
const flakyCounters = new Map<string, number>();

/** Reset flaky counters (useful for demos/tests). */
export function resetFlakyCounters(): void {
  flakyCounters.clear();
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Deterministic hotels for a city not in the fixed catalogue. */
function generatedHotels(city: string, supplier: SupplierId): Hotel[] {
  const h = hashString(city.toLowerCase());
  const base = 3000 + (h % 2000); // 3000–4999
  const delta = supplier === 'A' ? 0 : ((h >> 3) % 3 - 1) * 150; // B: -150 / 0 / +150
  return [
    { hotelId: `${city.slice(0, 3).toUpperCase()}-1`, name: `${city} Grand`, price: base + delta, supplier },
    { hotelId: `${city.slice(0, 3).toUpperCase()}-2`, name: `${city} Comfort Inn`, price: base - 400 + delta, supplier },
  ];
}

function baseHotels(city: string, supplier: SupplierId): Hotel[] {
  const key = city.trim().toLowerCase();
  const rows = CATALOGUE[key];
  if (rows) {
    return rows.map(([hotelId, name, priceA, priceB]) => ({
      hotelId,
      name,
      price: supplier === 'A' ? priceA : priceB,
      supplier,
    }));
  }
  return generatedHotels(city, supplier);
}

export function resolveSupplierResponse(
  supplier: SupplierId,
  city: string,
  scenario: SupplierScenario = 'normal',
): SupplierResponse {
  const hotels = baseHotels(city, supplier);

  switch (scenario) {
    case 'delay':
      return { hotels, delayMs: 1000, hang: false, error: false };
    case 'slow':
      return { hotels, delayMs: 6000, hang: false, error: false };
    case 'timeout':
      return { hotels, delayMs: 0, hang: true, error: false };
    case 'empty':
      return { hotels: [], delayMs: 50, hang: false, error: false };
    case 'error':
      return { hotels: [], delayMs: 50, hang: false, error: true };
    case 'flaky2': {
      const key = `${supplier}:${city.toLowerCase()}`;
      const seen = flakyCounters.get(key) ?? 0;
      if (seen < 2) {
        flakyCounters.set(key, seen + 1);
        return { hotels: [], delayMs: 50, hang: false, error: true };
      }
      flakyCounters.delete(key);
      return { hotels, delayMs: 50, hang: false, error: false };
    }
    case 'cheapA': {
      // Make this supplier strictly cheaper than the other one.
      const cheap = hotels.map((h) => ({ ...h, price: Math.max(500, h.price - 800) }));
      return { hotels: cheap, delayMs: 50, hang: false, error: false };
    }
    case 'cheapB': {
      const cheap = hotels.map((h) => ({ ...h, price: Math.max(500, h.price - 800) }));
      return { hotels: cheap, delayMs: 50, hang: false, error: false };
    }
    case 'normal':
    default: {
      const delayMs = 50 + Math.floor(Math.random() * 200);
      return { hotels, delayMs, hang: false, error: false };
    }
  }
}
