import { pickCheapest } from '../src/compare';
import type { Hotel } from '../src/types';

const a = (price: number, name = 'A Hotel'): Hotel => ({ hotelId: 'A1', name, price, supplier: 'A' });
const b = (price: number, name = 'B Hotel'): Hotel => ({ hotelId: 'B1', name, price, supplier: 'B' });

describe('pickCheapest', () => {
  it('returns A when A is cheaper', () => {
    expect(pickCheapest([a(3000)], [b(4000)]))?.toEqual(a(3000));
  });

  it('returns B when B is cheaper', () => {
    expect(pickCheapest([a(4000)], [b(3000)]))?.toEqual(b(3000));
  });

  it('picks Supplier A deterministically on a tie', () => {
    const result = pickCheapest([a(4000, 'A Hotel')], [b(4000, 'B Hotel')]);
    expect(result?.supplier).toBe('A');
    expect(result?.price).toBe(4000);
  });

  it('picks the cheapest hotel within a supplier list', () => {
    const result = pickCheapest([a(5000, 'A Expensive'), a(3200, 'A Cheap')], [b(4500)]);
    expect(result?.name).toBe('A Cheap');
    expect(result?.price).toBe(3200);
  });

  it('uses the available result when one supplier returns empty', () => {
    expect(pickCheapest([], [b(3000)]))?.toEqual(b(3000));
    expect(pickCheapest([a(3000)], []))?.toEqual(a(3000));
  });

  it('returns null when both suppliers return empty', () => {
    expect(pickCheapest([], [])).toBeNull();
  });
});
