/**
 * Runs an asynchronous task for every item with at most `limit` tasks in flight.
 *
 * Results keep the order of the input, and each task is settled independently: one failure
 * does not stop the others. Aborting the signal stops scheduling new tasks and rejects.
 *
 * @param items - Items to process.
 * @param limit - Maximum number of concurrent tasks (at least 1).
 * @param task - Work to perform for one item.
 * @param signal - Optional cancellation signal.
 * @returns One settled result per item, in input order.
 * @throws The abort reason when `signal` is aborted.
 */
export async function mapSettledWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
  signal?: AbortSignal,
): Promise<PromiseSettledResult<R>[]> {
  // Filled by index as tasks settle, so the order matches the input.
  const results: PromiseSettledResult<R>[] = [];
  let nextIndex = 0;

  const worker = async (): Promise<void> => {
    while (nextIndex < items.length) {
      signal?.throwIfAborted();
      const index = nextIndex;
      nextIndex += 1;
      try {
        results[index] = { status: 'fulfilled', value: await task(items[index], index) };
      } catch (reason) {
        signal?.throwIfAborted();
        results[index] = { status: 'rejected', reason };
      }
    }
  };

  const workerCount = Math.max(1, Math.min(Math.floor(limit), items.length));
  await Promise.all(Array.from({ length: workerCount }, worker));
  return results;
}
