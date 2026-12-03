import { useState } from 'react';
import type { FormEvent } from 'react';
import './App.css';

// API base URL: set VITE_API_URL to the backend URL in production.
// Defaults to "" so the Vite dev proxy (/api -> http://localhost:3001) is used.
const API_BASE_URL = import.meta.env.VITE_API_URL ?? '';

interface Hotel {
  hotelId: string;
  name: string;
  price: number;
  supplier: 'A' | 'B';
}

interface SearchSuccessResponse {
  hotel: Hotel;
  supplier: 'A' | 'B';
  city: string;
  checkIn: string;
  checkOut: string;
}

interface SearchMessageResponse {
  message: string;
  city?: string;
  checkIn?: string;
  checkOut?: string;
  cancelled?: boolean;
}

interface SearchErrorResponse {
  error: string;
}

type SearchResult =
  | { kind: 'hotel'; data: SearchSuccessResponse }
  | { kind: 'message'; message: string };

function formatPrice(price: number): string {
  return `₹${price.toLocaleString('en-IN')}`;
}

export default function App() {
  const [city, setCity] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function validate(): string | null {
    if (!city.trim()) return 'Please enter a city.';
    if (!checkIn) return 'Please select a check-in date.';
    if (!checkOut) return 'Please select a check-out date.';
    if (checkOut <= checkIn) return 'Check-out date must be after the check-in date.';
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validate();
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setFormError(null);
    setError(null);
    setResult(null);
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/search-hotels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: city.trim(),
          checkIn,
          checkOut,
        }),
      });

      const data: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          data !== null &&
          typeof data === 'object' &&
          'error' in data &&
          typeof (data as SearchErrorResponse).error === 'string'
            ? (data as SearchErrorResponse).error
            : 'Something went wrong. Please try again.';
        setError(message);
        return;
      }

      if (
        data !== null &&
        typeof data === 'object' &&
        'hotel' in data &&
        typeof (data as SearchSuccessResponse).hotel === 'object'
      ) {
        setResult({ kind: 'hotel', data: data as SearchSuccessResponse });
        return;
      }

      if (
        data !== null &&
        typeof data === 'object' &&
        'message' in data &&
        typeof (data as SearchMessageResponse).message === 'string'
      ) {
        setResult({ kind: 'message', message: (data as SearchMessageResponse).message });
        return;
      }

      setError('Unexpected response from the server. Please try again.');
    } catch {
      setError('Could not reach the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="container">
      <h1>Hotel Rate Comparator</h1>

      <form onSubmit={handleSubmit} noValidate>
        <label>
          City
          <input
            type="text"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="e.g. Goa"
            autoComplete="off"
          />
        </label>

        <label>
          Check-in Date
          <input
            type="date"
            value={checkIn}
            onChange={(event) => setCheckIn(event.target.value)}
          />
        </label>

        <label>
          Check-out Date
          <input
            type="date"
            value={checkOut}
            onChange={(event) => setCheckOut(event.target.value)}
          />
        </label>

        {formError !== null && (
          <p className="error" role="alert">
            {formError}
          </p>
        )}

        <button type="submit" disabled={loading}>
          {loading ? 'Searching...' : 'Search hotels'}
        </button>
      </form>

      <p className="note">
        This search compares rates from two suppliers and returns the cheapest available rate.
      </p>

      {loading && <p className="status">Searching...</p>}

      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {result !== null && result.kind === 'message' && (
        <p className="status" role="status">
          {result.message}
        </p>
      )}

      {result !== null && result.kind === 'hotel' && (
        <section className="result" aria-live="polite">
          <h2>{result.data.hotel.name}</h2>
          <p className="price">{formatPrice(result.data.hotel.price)}</p>
          <p>Supplier {result.data.supplier === 'A' ? 'A' : 'B'}</p>
          <p>
            {result.data.city} &middot; {result.data.checkIn} to {result.data.checkOut}
          </p>
        </section>
      )}
    </main>
  );
}
