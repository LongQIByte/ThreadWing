import assert from 'node:assert/strict';
import test from 'node:test';
import { ThreadMonitor } from '../lib/thread-monitor.js';

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitFor(predicate, timeoutMs = 500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await wait(5);
  }
  throw new Error('Timed out waiting for monitor state');
}

test('does not announce historical completions after seeding', async () => {
  const timestamp = Math.floor(Date.now() / 1_000) - 30;
  const threads = [{ id: 'existing', title: 'Existing', activityAt: timestamp }];
  let reads = 0;
  const completions = [];
  const monitor = new ThreadMonitor({
    fetchThreads: async () => threads,
    readThread: async () => {
      reads += 1;
      return { turns: [{ id: 'old-turn', status: 'completed' }] };
    },
    onThreads: () => {},
    onCompleted: (completion) => completions.push(completion),
    intervalMs: 8,
  });

  monitor.seed(threads);
  monitor.start();
  await wait(30);
  monitor.stop();

  assert.equal(reads, 0);
  assert.deepEqual(completions, []);
});

test('announces an externally completed turn once', async () => {
  const timestamp = Math.floor(Date.now() / 1_000) - 30;
  let threads = [{ id: 'external', title: 'External task', activityAt: timestamp }];
  const completions = [];
  const monitor = new ThreadMonitor({
    fetchThreads: async () => threads,
    readThread: async () => ({ turns: [{ id: 'turn-1', status: 'completed' }] }),
    onThreads: () => {},
    onCompleted: (completion) => completions.push(completion),
    intervalMs: 8,
  });

  monitor.seed(threads);
  monitor.start();
  threads = [{ id: 'external', title: 'External task', activityAt: timestamp + 1 }];
  await waitFor(() => completions.length === 1);
  await wait(30);
  monitor.reportCompletion('external', { id: 'turn-1', status: 'completed' });
  monitor.stop();

  assert.equal(completions.length, 1);
  assert.equal(completions[0].thread.id, 'external');
  assert.equal(completions[0].turnId, 'turn-1');
});

test('ignores incomplete direct turn notifications', () => {
  const completions = [];
  const monitor = new ThreadMonitor({
    fetchThreads: async () => [],
    readThread: async () => ({ turns: [] }),
    onThreads: () => {},
    onCompleted: (completion) => completions.push(completion),
  });

  monitor.reportCompletion('thread-1', { id: 'turn-1', status: 'inProgress' });
  assert.deepEqual(completions, []);
});
