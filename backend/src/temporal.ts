import { Client, Connection } from '@temporalio/client';
import type { SearchInput, SearchResult } from './types';
import { searchHotels } from './workflows';

/**
 * Temporal client helper used by the Express API.
 * Connects to the Temporal server (default localhost:7233 — the address a
 * local `temporal server start-dev` listens on). Override with
 * TEMPORAL_ADDRESS. The task queue defaults to 'hotel-search'
 * (TEMPORAL_TASK_QUEUE).
 */

const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
export const TASK_QUEUE = process.env.TEMPORAL_TASK_QUEUE ?? 'hotel-search';

let clientPromise: Promise<Client> | null = null;

export function getClient(): Promise<Client> {
  if (!clientPromise) {
    clientPromise = Connection.connect({ address: TEMPORAL_ADDRESS }).then(
      (connection) => new Client({ connection }),
    );
  }
  return clientPromise;
}

/** Start a search workflow and wait for its result. */
export async function runSearch(
  input: SearchInput,
): Promise<{ workflowId: string; result: SearchResult }> {
  const client = await getClient();
  const workflowId = `search-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const handle = await client.workflow.start(searchHotels, {
    workflowId,
    taskQueue: TASK_QUEUE,
    args: [input],
  });
  const result = await handle.result();
  return { workflowId, result };
}

/** Cancel a running search workflow (user cancellation). */
export async function cancelSearch(workflowId: string): Promise<void> {
  const client = await getClient();
  const handle = client.workflow.getHandle(workflowId);
  await handle.cancel();
}
