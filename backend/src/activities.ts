import type { Hotel, SearchInput, SupplierId } from './types';

/**
 * Activities: each one calls a mock supplier HTTP endpoint.
 * The workflow retries these automatically (retry policy), so a transient
 * supplier failure is retried inside Temporal — the workflow only sees the
 * final outcome. A non-2xx response throws, which is what triggers a retry.
 *
 * The supplier base URL defaults to the local backend (the worker and the
 * backend run side by side). Override with SUPPLIER_BASE_URL.
 */
const SUPPLIER_BASE_URL = process.env.SUPPLIER_BASE_URL ?? 'http://localhost:3001';

async function fetchSupplier(supplier: SupplierId, input: SearchInput): Promise<Hotel[]> {
  const scenario = supplier === 'A' ? input.scenarioA ?? 'normal' : input.scenarioB ?? 'normal';
  const url = new URL(`${SUPPLIER_BASE_URL}/supplier${supplier}/hotels`);
  url.searchParams.set('city', input.city);
  url.searchParams.set('checkIn', input.checkIn);
  url.searchParams.set('checkOut', input.checkOut);
  url.searchParams.set('scenario', scenario);

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Supplier ${supplier} failed with HTTP ${res.status}`);
  }
  const body = (await res.json()) as { hotels: Hotel[] };
  // Tag each hotel with its supplier (the endpoint already does this, but
  // be defensive in case the payload ever comes back untagged).
  return body.hotels.map((h) => ({ ...h, supplier }));
}

export async function fetchSupplierA(input: SearchInput): Promise<Hotel[]> {
  return fetchSupplier('A', input);
}

export async function fetchSupplierB(input: SearchInput): Promise<Hotel[]> {
  return fetchSupplier('B', input);
}
