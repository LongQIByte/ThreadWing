export class CodexSocket extends EventTarget {
  constructor({ i18n }) {
    super();
    this.i18n = i18n;
    this.socket = null;
    this.retryTimer = null;
    this.retryCount = 0;
    this.generation = 0;
    this.url = buildSocketUrl();
  }

  connect() {
    clearTimeout(this.retryTimer);
    const generation = ++this.generation;
    this.#emit('state', { state: 'connecting', url: this.url });

    try {
      this.socket = new WebSocket(this.url);
    } catch (error) {
      this.#scheduleReconnect(generation, error.message);
      return;
    }

    this.socket.addEventListener('open', () => {
      if (generation !== this.generation) return;
      this.retryCount = 0;
      this.#emit('state', { state: 'connected', url: this.url });
    });

    this.socket.addEventListener('message', (event) => {
      if (generation !== this.generation) return;
      try {
        this.#emit('message', JSON.parse(event.data));
      } catch {
        this.#emit('error', { message: this.i18n.t('socket.invalidData') });
      }
    });

    this.socket.addEventListener('close', () => {
      if (generation !== this.generation) return;
      this.#scheduleReconnect(generation, this.i18n.t('socket.disconnected'));
    });

    this.socket.addEventListener('error', () => {
      if (generation === this.generation) this.#emit('state', { state: 'failed', url: this.url });
    });
  }

  send(type, payload = {}) {
    if (this.socket?.readyState !== WebSocket.OPEN) {
      this.#emit('error', { message: this.i18n.t('socket.notReady') });
      return false;
    }
    this.socket.send(JSON.stringify({ type, ...payload }));
    return true;
  }

  reconnect() {
    this.socket?.close();
    this.connect();
  }

  #scheduleReconnect(generation, message) {
    if (generation !== this.generation) return;
    this.#emit('state', { state: 'failed', url: this.url, message });
    const delay = Math.min(8000, 900 * (2 ** this.retryCount));
    this.retryCount += 1;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      if (generation === this.generation) this.connect();
    }, delay);
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

function buildSocketUrl() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.host}/ws`;
}
