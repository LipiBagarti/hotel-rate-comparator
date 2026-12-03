import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities';
import { TASK_QUEUE } from './temporal';

/**
 * Temporal Worker: runs the searchHotels workflow and the supplier
 * activities. Connects to the Temporal server at TEMPORAL_ADDRESS
 * (default localhost:7233 — what `temporal server start-dev` provides).
 *
 * Run:  npm run worker   (after `npm run build`)
 * Dev:  npm run worker:dev
 */
async function run(): Promise<void> {
  const address = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
  const connection = await NativeConnection.connect({ address });
  const worker = await Worker.create({
    connection,
    workflowsPath: require.resolve('./workflows'),
    activities,
    taskQueue: TASK_QUEUE,
  });
  console.log(`Worker listening on task queue "${TASK_QUEUE}" (Temporal at ${address})`);
  await worker.run();
}

run().catch((err) => {
  console.error('Worker failed to start:', err);
  process.exit(1);
});
