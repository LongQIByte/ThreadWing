import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const DEFAULT_TIMEOUT = 60_000;
const MAC_DESKTOP_CODEX_PATHS = [
  '/Applications/ChatGPT.app/Contents/Resources/codex',
  '/Applications/Codex.app/Contents/Resources/codex',
];

export function resolveCodexCommand({
  env = process.env,
  platform = process.platform,
  home = homedir(),
} = {}) {
  const override = env.CODEX_BINARY?.trim();
  if (override) return override;

  if (platform === 'darwin') {
    const candidates = [
      ...MAC_DESKTOP_CODEX_PATHS,
      path.join(home, 'Applications/ChatGPT.app/Contents/Resources/codex'),
      path.join(home, 'Applications/Codex.app/Contents/Resources/codex'),
    ];
    for (const candidate of candidates) {
      try {
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
        // Try the next desktop installation before falling back to PATH.
      }
    }
  }

  return 'codex';
}

export class CodexClient extends EventEmitter {
  constructor({ command = resolveCodexCommand() } = {}) {
    super();
    this.command = command;
    this.process = null;
    this.pending = new Map();
    this.nextId = 1;
    this.ready = false;
    this.serverInfo = null;
    this.outputBuffer = '';
  }

  async start() {
    if (this.process) return this.serverInfo;

    this.process = spawn(this.command, ['app-server'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: process.env,
    });

    this.process.once('error', (error) => this.#handleExit(error));
    this.process.once('exit', (code, signal) => {
      this.#handleExit(new Error(`Codex App Server 已退出 (${signal || code})`));
    });

    this.process.stdout.setEncoding('utf8');
    this.process.stdout.on('data', (chunk) => this.#handleChunk(chunk));
    this.process.stderr.setEncoding('utf8');
    this.process.stderr.on('data', (chunk) => {
      const message = chunk.trim();
      if (message) this.emit('log', message);
    });

    this.serverInfo = await this.request('initialize', {
      clientInfo: {
        name: 'threadwing',
        title: 'ThreadWing',
        version: '1.0.0',
      },
      capabilities: { experimentalApi: true },
    }, 30_000);

    this.notify('initialized');
    this.ready = true;
    this.emit('ready', this.serverInfo);
    return this.serverInfo;
  }

  request(method, params = {}, timeoutMs = DEFAULT_TIMEOUT) {
    if (!this.process?.stdin?.writable) {
      return Promise.reject(new Error('Codex App Server 尚未运行'));
    }

    const id = this.nextId++;
    const request = { id, method, params };

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(String(id));
        reject(new Error(`${method} 请求超时`));
      }, timeoutMs);

      this.pending.set(String(id), { resolve, reject, timer, method });
      this.#write(request);
    });
  }

  notify(method, params) {
    const message = params === undefined ? { method } : { method, params };
    this.#write(message);
  }

  respond(id, result) {
    this.#write({ id, result });
  }

  respondError(id, code, message) {
    this.#write({ id, error: { code, message } });
  }

  close() {
    this.ready = false;
    this.process?.kill('SIGTERM');
    this.process = null;
  }

  #write(message) {
    this.process.stdin.write(`${JSON.stringify(message)}\n`);
  }

  #handleChunk(chunk) {
    this.outputBuffer += chunk;
    const { objects, rest } = extractJsonObjects(this.outputBuffer);
    this.outputBuffer = rest;
    for (const object of objects) this.#handleObject(object);
  }

  #handleObject(object) {
    let message;
    try {
      message = JSON.parse(object);
    } catch (error) {
      this.emit('log', `无法解析 App Server 输出 (${error.message})：${object.slice(0, 240)}`);
      return;
    }

    if (message.method && message.id !== undefined) {
      this.emit('serverRequest', message);
      return;
    }

    if (message.method) {
      this.emit('notification', message);
      return;
    }

    const pending = this.pending.get(String(message.id));
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pending.delete(String(message.id));

    if (message.error) {
      const detail = message.error.data ? `：${JSON.stringify(message.error.data)}` : '';
      pending.reject(new Error(`${message.error.message || pending.method}${detail}`));
    } else {
      pending.resolve(message.result);
    }
  }

  #handleExit(error) {
    if (!this.process && !this.pending.size) return;
    this.ready = false;
    this.process = null;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
    this.emit('offline', error);
  }
}

function extractJsonObjects(input) {
  const objects = [];
  let cursor = 0;

  while (cursor < input.length) {
    while (cursor < input.length && /\s/.test(input[cursor])) cursor += 1;
    if (cursor >= input.length) return { objects, rest: '' };
    if (input[cursor] !== '{') {
      const nextObject = input.indexOf('{', cursor + 1);
      if (nextObject < 0) return { objects, rest: input.slice(cursor) };
      cursor = nextObject;
    }

    const start = cursor;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let complete = false;

    for (; cursor < input.length; cursor += 1) {
      const character = input[cursor];
      if (inString) {
        if (escaped) escaped = false;
        else if (character === '\\') escaped = true;
        else if (character === '"') inString = false;
        continue;
      }
      if (character === '"') inString = true;
      else if (character === '{') depth += 1;
      else if (character === '}') {
        depth -= 1;
        if (depth === 0) {
          objects.push(input.slice(start, cursor + 1));
          cursor += 1;
          complete = true;
          break;
        }
      }
    }

    if (!complete) return { objects, rest: input.slice(start) };
  }

  return { objects, rest: '' };
}
