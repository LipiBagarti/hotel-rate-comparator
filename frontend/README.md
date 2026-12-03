# Hotel Rate Comparator — Frontend

Vite + React + TypeScript app. Compares hotel rates from two suppliers and
shows the cheapest rate.

## Run

```bash
npm install
npm run dev      # dev server (proxies /api to http://localhost:3001)
npm run build    # type-check + production build
npm run preview  # serve the production build locally
```

## Configuration

- `VITE_API_URL` — backend base URL. Leave unset in dev to use the Vite
  proxy (`/api` → `http://localhost:3001`). In production, set it to the
  backend URL, e.g. `VITE_API_URL=http://localhost:3001`.

The app POSTs only `{ city, checkIn, checkOut }` to `/api/search-hotels`.
