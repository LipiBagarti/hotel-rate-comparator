import express from 'express';
import { resetFlakyCounters, resolveSupplierResponse } from './suppliers';
import { cancelSearch, runSearch } from './temporal';
import type { SupplierId, SupplierScenario } from './types';

/**
 * Express API + mock supplier endpoints.
 *
 * - GET  /supplierA/hotels?city=&checkIn=&checkOut=&scenario=
 * - GET  /supplierB/hotels?city=&checkIn=&checkOut=&scenario=
 * - POST /api/search-hotels            { city, checkIn, checkOut, scenarioA?, scenarioB? }
 * - POST /api/search-hotels/:workflowId/cancel
 * - GET  /health
 *
 * The search endpoint starts a Temporal workflow and awaits its result.
 * Port defaults to 3001 (env PORT).
 */

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT ?? 3001);

function isScenario(value: unknown): value is SupplierScenario {
  return (
    typeof value === 'string' &&
    ['normal', 'delay', 'slow', 'timeout', 'empty', 'error', 'flaky2', 'cheapA', 'cheapB'].includes(value)
  );
}

function supplierHandler(supplier: SupplierId) {
  return (req: express.Request, res: express.Response): void => {
    const city = String(req.query.city ?? '');
    const scenarioRaw = req.query.scenario ?? 'normal';
    if (!city) {
      res.status(400).json({ error: 'city is required' });
      return;
    }
    if (!isScenario(scenarioRaw)) {
      res.status(400).json({ error: `unknown scenario: ${scenarioRaw}` });
      return;
    }
    const r = resolveSupplierResponse(supplier, city, scenarioRaw);
    if (r.hang) {
      // Intentionally never respond: the HTTP request hangs and the
      // workflow's 5 s activity startToCloseTimeout fires. The socket is
      // left open on purpose; the client (activity) gives up first.
      return;
    }
    setTimeout(() => {
      if (r.error) {
        res.status(500).json({ error: `Supplier ${supplier} failed` });
        return;
      }
      res.json({ hotels: r.hotels });
    }, r.delayMs);
  };
}

app.get('/supplierA/hotels', supplierHandler('A'));
app.get('/supplierB/hotels', supplierHandler('B'));

/** Reset the flaky2 counters (demo/testing convenience). */
app.post('/__reset-flaky', (_req, res) => {
  resetFlakyCounters();
  res.json({ ok: true });
});

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/search-hotels', async (req, res): Promise<void> => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const city = body.city;
  const checkIn = body.checkIn;
  const checkOut = body.checkOut;
  const scenarioA = body.scenarioA;
  const scenarioB = body.scenarioB;

  if (!city || typeof city !== 'string') {
    res.status(400).json({ error: 'city is required' });
    return;
  }
  if (!checkIn || typeof checkIn !== 'string' || !checkOut || typeof checkOut !== 'string') {
    res.status(400).json({ error: 'checkIn and checkOut are required (YYYY-MM-DD)' });
    return;
  }
  if (checkOut <= checkIn) {
    res.status(400).json({ error: 'checkOut must be after checkIn' });
    return;
  }
  if (scenarioA !== undefined && !isScenario(scenarioA)) {
    res.status(400).json({ error: `unknown scenarioA: ${scenarioA}` });
    return;
  }
  if (scenarioB !== undefined && !isScenario(scenarioB)) {
    res.status(400).json({ error: `unknown scenarioB: ${scenarioB}` });
    return;
  }

  try {
    const { workflowId, result } = await runSearch({
      city,
      checkIn,
      checkOut,
      scenarioA: scenarioA as SupplierScenario | undefined,
      scenarioB: scenarioB as SupplierScenario | undefined,
    });
    // 200 for hotel found, "No hotels found", and cancelled; the body
    // carries which outcome it was.
    res.json({ ...result, workflowId });
  } catch (err) {
    // Both suppliers failed (or Temporal is unreachable): the workflow
    // itself failed, so this is a 502.
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Search failed',
    });
  }
});

app.post('/api/search-hotels/:workflowId/cancel', async (req, res): Promise<void> => {
  try {
    await cancelSearch(req.params.workflowId);
    res.json({ cancelled: true, workflowId: req.params.workflowId });
  } catch {
    res.status(404).json({ error: 'workflow not found or could not be cancelled' });
  }
});

app.listen(PORT, () => {
  console.log(`Hotel Rate Comparator backend listening on http://localhost:${PORT}`);
  console.log(`  Suppliers: GET /supplierA/hotels and /supplierB/hotels?city=&scenario=`);
  console.log(`  Search:    POST /api/search-hotels`);
});
