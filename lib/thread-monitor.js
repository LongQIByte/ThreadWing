const DEFAULT_INTERVAL_MS = 2_500;
const MAX_CHANGED_THREADS_PER_POLL = 6;
const MAX_SEEN_COMPLETIONS = 500;

export class ThreadMonitor {
  constructor({
    fetchThreads,
    readThread,
    onThreads,
    onCompleted,
    onError = () => {},
    intervalMs = DEFAULT_INTERVAL_MS,
  }) {
    this.fetchThreads = fetchThreads;
    this.readThread = readThread;
    this.onThreads = onThreads;
    this.onCompleted = onCompleted;
    this.onError = onError;
    this.intervalMs = intervalMs;
    this.startedAt = Math.floor(Date.now() / 1_000);
    this.threads = new Map();
    this.versions = new Map();
    this.seenCompletions = new Set();
    this.fingerprint = '';
    this.initialized = false;
    this.running = false;
    this.polling = false;
    this.timer = null;
  }

  seed(threads) {
    if (this.initialized) return;
    this.#remember(threads);
    this.initialized = true;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.#schedule(0);
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = null;
  }

  reportCompletion(threadId, turn = {}) {
    if (!threadId || normalizeStatus(turn.status) !== 'completed') return;
    this.#emitCompletion(this.threads.get(threadId) || { id: threadId }, turn.id);
  }

  async #poll() {
    if (!this.running || this.polling) return;
    this.polling = true;
    try {
      const threads = await this.fetchThreads();
      if (!this.initialized) {
        this.seed(threads);
        return;
      }

      const previousVersions = this.versions;
      const previousFingerprint = this.fingerprint;
      const changed = threads.filter((thread) => {
        const previous = previousVersions.get(thread.id);
        const current = versionOf(thread);
        return previous === undefined
          ? current >= this.startedAt - 5
          : current > previous;
      });

      this.#remember(threads);
      if (this.fingerprint !== previousFingerprint) this.onThreads(threads);

      for (const thread of changed.slice(0, MAX_CHANGED_THREADS_PER_POLL)) {
        await this.#inspectThread(thread);
      }
    } catch (error) {
      this.onError(error);
    } finally {
      this.polling = false;
      if (this.running) this.#schedule(this.intervalMs);
    }
  }

  async #inspectThread(thread) {
    try {
      const fullThread = await this.readThread(thread.id);
      const latestTurn = [...(fullThread.turns || [])].reverse()[0];
      if (normalizeStatus(latestTurn?.status) === 'completed') {
        this.#emitCompletion(thread, latestTurn.id);
      }
    } catch (error) {
      this.onError(error);
    }
  }

  #emitCompletion(thread, turnId) {
    const key = `${thread.id}:${turnId || 'latest'}`;
    if (this.seenCompletions.has(key)) return;
    this.seenCompletions.add(key);
    if (this.seenCompletions.size > MAX_SEEN_COMPLETIONS) {
      this.seenCompletions.delete(this.seenCompletions.values().next().value);
    }
    this.onCompleted({
      thread,
      turnId: turnId || null,
      status: 'completed',
      completedAt: Math.floor(Date.now() / 1_000),
    });
  }

  #remember(threads) {
    this.threads = new Map(threads.map((thread) => [thread.id, thread]));
    this.versions = new Map(threads.map((thread) => [thread.id, versionOf(thread)]));
    this.fingerprint = threads
      .map((thread) => `${thread.id}:${thread.title}:${versionOf(thread)}`)
      .join('|');
  }

  #schedule(delay) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.#poll(), delay);
  }
}

function versionOf(thread) {
  return Number(thread.activityAt || thread.updatedAt || 0);
}

function normalizeStatus(status) {
  return status?.type || status || '';
}
