import path from 'node:path';
import { ThreadMonitor } from './thread-monitor.js';

const MAX_PROMPT_LENGTH = 20_000;
const RECENT_THREAD_LIMIT = 50;

export class Controller {
  constructor(client, { cwd }) {
    this.client = client;
    this.cwd = cwd;
    this.clients = new Set();
    this.contexts = new WeakMap();
    this.loadedThreads = new Set();
    this.pendingInteractions = new Map();
    this.refreshTimer = null;
    this.threadListPromise = null;
    this.threadMonitor = new ThreadMonitor({
      fetchThreads: () => this.listThreads(),
      readThread: async (threadId) => {
        const result = await this.client.request('thread/read', { threadId, includeTurns: true });
        return result.thread;
      },
      onThreads: (threads) => this.broadcast('threads.data', { threads }),
      onCompleted: (completion) => this.broadcast('thread.completed', completion),
      onError: (error) => this.client.emit('log', `Thread monitor: ${error.message}`),
    });

    client.on('notification', (message) => this.#handleNotification(message));
    client.on('serverRequest', (message) => this.#handleServerRequest(message));
    client.on('offline', (error) => this.broadcast('system.offline', { message: error.message }));
  }

  attach(socket) {
    const context = {
      socket,
      selectedThreadId: null,
      activeTurnId: null,
      lastPrompt: '',
      effort: 'high',
      preferredThreadId: null,
    };
    this.clients.add(socket);
    this.contexts.set(socket, context);

    this.send(socket, 'system.ready', {
      cwd: this.cwd,
      codex: this.client.serverInfo?.userAgent || 'Codex App Server',
    });

    socket.on('message', (data) => this.#handleClientMessage(context, data));
    let detached = false;
    const detach = () => {
      if (detached) return;
      detached = true;
      this.clients.delete(socket);
      if (!this.clients.size) this.threadMonitor.stop();
    };
    socket.on('close', detach);
    socket.on('error', detach);
    this.#bootstrap(context);
  }

  dispose() {
    clearTimeout(this.refreshTimer);
    this.threadMonitor.stop();
  }

  send(socket, type, payload = {}) {
    if (socket.readyState === 1) socket.send(JSON.stringify({ type, ...payload }));
  }

  broadcast(type, payload = {}, predicate = () => true) {
    for (const socket of this.clients) {
      const context = this.contexts.get(socket);
      if (predicate(context)) this.send(socket, type, payload);
    }
  }

  async listThreads() {
    if (this.threadListPromise) return this.threadListPromise;
    this.threadListPromise = this.#fetchRecentThreads();
    try {
      return await this.threadListPromise;
    } finally {
      this.threadListPromise = null;
    }
  }

  async #fetchRecentThreads() {
    const result = await this.client.request('thread/list', {
      limit: RECENT_THREAD_LIMIT,
      sortKey: 'recency_at',
      sortDirection: 'desc',
      archived: false,
      useStateDbOnly: true,
    });
    return result.data.map(summarizeThread);
  }

  async #bootstrap(context) {
    try {
      const threads = await this.listThreads();
      this.threadMonitor.seed(threads);
      this.threadMonitor.start();
      this.send(context.socket, 'threads.data', { threads });
      const savedThread = threads.find((thread) => thread.id === context.preferredThreadId);
      const preferred = (savedThread?.cwd === this.cwd ? savedThread : null)
        || threads.find((thread) => thread.cwd === this.cwd && thread.status === 'active')
        || threads.find((thread) => thread.cwd === this.cwd)
        || savedThread
        || threads.find((thread) => thread.status === 'active')
        || threads[0];
      if (preferred) await this.#selectThread(context, preferred.id);
    } catch (error) {
      this.#reportError(context, error);
    }
  }

  async #handleClientMessage(context, raw) {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      this.#reportError(context, new Error('收到无法识别的控制消息'));
      return;
    }

    try {
      switch (message.type) {
        case 'client.ready':
          context.preferredThreadId = typeof message.preferredThreadId === 'string' ? message.preferredThreadId : null;
          break;
        case 'threads.refresh':
          await this.#refreshClientThreads(context);
          break;
        case 'thread.select':
          await this.#selectThread(context, message.threadId);
          break;
        case 'thread.new':
          await this.#newThread(context);
          break;
        case 'prompt.send':
          await this.#sendPrompt(context, message.text);
          break;
        case 'turn.stop':
          await this.#stopTurn(context);
          break;
        case 'turn.retry':
          await this.#sendPrompt(context, context.lastPrompt);
          break;
        case 'review.start':
          await this.#startReview(context);
          break;
        case 'reasoning.set':
          context.effort = normalizeEffort(message.effort);
          this.send(context.socket, 'reasoning.changed', { effort: context.effort });
          break;
        case 'interaction.resolve':
          this.#resolveInteraction(context, message);
          break;
        default:
          throw new Error(`暂不支持控制指令：${message.type}`);
      }
    } catch (error) {
      this.#reportError(context, error);
    }
  }

  async #refreshClientThreads(context) {
    const threads = await this.listThreads();
    this.send(context.socket, 'threads.data', {
      threads,
      selectedThreadId: context.selectedThreadId,
    });
  }

  async #selectThread(context, threadId) {
    if (typeof threadId !== 'string' || !threadId) throw new Error('任务 ID 无效');
    const result = await this.client.request('thread/read', { threadId, includeTurns: true });
    context.selectedThreadId = threadId;
    context.activeTurnId = findActiveTurn(result.thread)?.id || null;
    context.lastPrompt = findLastPrompt(result.thread) || context.lastPrompt;
    this.send(context.socket, 'thread.selected', {
      thread: summarizeThread(result.thread),
      history: extractHistory(result.thread),
      activeTurnId: context.activeTurnId,
    });
  }

  async #newThread(context) {
    const result = await this.client.request('thread/start', { cwd: this.cwd });
    this.loadedThreads.add(result.thread.id);
    context.selectedThreadId = result.thread.id;
    context.activeTurnId = null;
    context.lastPrompt = '';
    this.send(context.socket, 'thread.selected', {
      thread: summarizeThread(result.thread),
      history: [],
      activeTurnId: null,
    });
    await this.#refreshAllThreads();
  }

  async #ensureLoaded(threadId) {
    if (this.loadedThreads.has(threadId)) return;
    await this.client.request('thread/resume', { threadId });
    this.loadedThreads.add(threadId);
  }

  async #sendPrompt(context, rawText) {
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!text) throw new Error('还没有可发送的内容');
    if (text.length > MAX_PROMPT_LENGTH) throw new Error('输入内容过长');
    if (!context.selectedThreadId) await this.#newThread(context);
    await this.#ensureLoaded(context.selectedThreadId);

    const input = [{ type: 'text', text }];
    this.send(context.socket, 'prompt.accepted', { text });
    context.lastPrompt = text;

    if (context.activeTurnId) {
      await this.client.request('turn/steer', {
        threadId: context.selectedThreadId,
        expectedTurnId: context.activeTurnId,
        input,
      });
      return;
    }

    const result = await this.client.request('turn/start', {
      threadId: context.selectedThreadId,
      input,
      effort: context.effort,
    });
    context.activeTurnId = result.turn.id;
    this.send(context.socket, 'turn.status', {
      threadId: context.selectedThreadId,
      turnId: result.turn.id,
      status: result.turn.status,
    });
  }

  async #stopTurn(context) {
    if (!context.selectedThreadId || !context.activeTurnId) {
      throw new Error('当前没有正在运行的任务');
    }
    await this.client.request('turn/interrupt', {
      threadId: context.selectedThreadId,
      turnId: context.activeTurnId,
    });
  }

  async #startReview(context) {
    if (!context.selectedThreadId) await this.#newThread(context);
    await this.#ensureLoaded(context.selectedThreadId);
    await this.client.request('review/start', {
      threadId: context.selectedThreadId,
      target: { type: 'uncommittedChanges' },
      delivery: 'inline',
    });
  }

  #handleNotification({ method, params = {} }) {
    const threadId = params.threadId || params.thread?.id;
    const forThread = (context) => !threadId || context?.selectedThreadId === threadId;

    if (method === 'item/agentMessage/delta') {
      this.broadcast('assistant.delta', {
        threadId,
        turnId: params.turnId,
        delta: params.delta,
      }, forThread);
      return;
    }

    if (method === 'turn/started') {
      this.broadcast('turn.status', {
        threadId,
        turnId: params.turn.id,
        status: params.turn.status,
      }, (context) => {
        if (!forThread(context)) return false;
        context.activeTurnId = params.turn.id;
        return true;
      });
      return;
    }

    if (method === 'turn/completed') {
      this.broadcast('turn.status', {
        threadId,
        turnId: params.turn.id,
        status: params.turn.status,
        error: params.turn.error || null,
      }, (context) => {
        if (!forThread(context)) return false;
        context.activeTurnId = null;
        return true;
      });
      this.threadMonitor.reportCompletion(threadId, params.turn);
      this.#scheduleThreadRefresh();
      return;
    }

    if (method === 'item/started' || method === 'item/completed') {
      this.broadcast('activity.changed', {
        phase: method.endsWith('started') ? 'started' : 'completed',
        item: summarizeItem(params.item),
      }, forThread);
      if (method === 'item/completed' && params.item?.type === 'agentMessage') {
        this.broadcast('assistant.final', { text: params.item.text, threadId }, forThread);
      }
      return;
    }

    if (method === 'error') {
      const message = params.error?.message || params.message || 'Codex 发生错误';
      this.broadcast('system.error', { message, threadId }, forThread);
      return;
    }

    if (method.startsWith('thread/')) this.#scheduleThreadRefresh();
  }

  #handleServerRequest(request) {
    const interaction = serializeInteraction(request);
    if (!interaction) {
      this.client.respondError(request.id, -32601, `ThreadWing cannot handle ${request.method}`);
      return;
    }
    this.pendingInteractions.set(String(request.id), request);
    const threadId = request.params?.threadId || request.params?.conversationId;
    this.broadcast('interaction.request', interaction, (context) => {
      return !threadId || context?.selectedThreadId === threadId;
    });
  }

  #resolveInteraction(context, message) {
    const request = this.pendingInteractions.get(String(message.id));
    if (!request) throw new Error('这个确认请求已经失效');
    const threadId = request.params?.threadId || request.params?.conversationId;
    if (threadId && context.selectedThreadId !== threadId) throw new Error('确认请求不属于当前任务');

    const result = buildInteractionResponse(request, message);
    this.client.respond(request.id, result);
    this.pendingInteractions.delete(String(request.id));
    this.broadcast('interaction.resolved', { id: String(request.id) });
  }

  #scheduleThreadRefresh() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => this.#refreshAllThreads(), 280);
  }

  async #refreshAllThreads() {
    try {
      const threads = await this.listThreads();
      this.broadcast('threads.data', { threads });
    } catch (error) {
      this.broadcast('system.error', { message: error.message });
    }
  }

  #reportError(context, error) {
    this.send(context.socket, 'system.error', { message: error.message || String(error) });
  }
}

function summarizeThread(thread) {
  const title = thread.name || thread.preview || path.basename(thread.cwd || '') || '未命名任务';
  return {
    id: thread.id,
    title: title.replace(/\s+/g, ' ').trim().slice(0, 100),
    cwd: thread.cwd,
    folder: path.basename(thread.cwd || '') || 'Agent',
    status: thread.status?.type || thread.status || 'notLoaded',
    updatedAt: thread.recencyAt || thread.updatedAt || thread.createdAt,
    activityAt: thread.updatedAt || thread.recencyAt || thread.createdAt,
  };
}

function extractHistory(thread) {
  const history = [];
  for (const turn of thread.turns || []) {
    for (const item of turn.items || []) {
      if (item.type === 'userMessage') {
        const text = item.content?.filter((part) => part.type === 'text').map((part) => part.text).join('\n');
        if (text) history.push({ role: 'user', text });
      }
      if (item.type === 'agentMessage' && item.text) history.push({ role: 'assistant', text: item.text });
    }
  }
  return history.slice(-12);
}

function findLastPrompt(thread) {
  return [...extractHistory(thread)].reverse().find((item) => item.role === 'user')?.text || '';
}

function findActiveTurn(thread) {
  return [...(thread.turns || [])].reverse().find((turn) => turn.status === 'inProgress');
}

function summarizeItem(item = {}) {
  return { id: item.id, type: item.type };
}

function normalizeEffort(effort) {
  return ['low', 'medium', 'high', 'xhigh'].includes(effort) ? effort : 'high';
}

function serializeInteraction(request) {
  const params = request.params || {};
  if (request.method === 'item/tool/requestUserInput') {
    return {
      id: String(request.id),
      kind: 'question',
      title: 'The agent needs your input',
      questions: params.questions || [],
    };
  }

  const modernApproval = request.method === 'item/commandExecution/requestApproval'
    || request.method === 'item/fileChange/requestApproval'
    || request.method === 'item/permissions/requestApproval';
  const legacyApproval = request.method === 'execCommandApproval'
    || request.method === 'applyPatchApproval';
  if (!modernApproval && !legacyApproval) return null;

  const command = Array.isArray(params.command) ? params.command.join(' ') : params.command;
  return {
    id: String(request.id),
    kind: 'approval',
    title: request.method.includes('permissions')
      ? '允许额外权限？'
      : request.method.includes('fileChange') || request.method.includes('Patch') ? '允许修改文件？' : '允许执行命令？',
    detail: params.reason || command || (params.permissions ? JSON.stringify(params.permissions, null, 2) : 'The agent is requesting permission to continue'),
  };
}

function buildInteractionResponse(request, message) {
  if (request.method === 'item/tool/requestUserInput') {
    const answers = {};
    for (const [id, value] of Object.entries(message.answers || {})) {
      answers[id] = { answers: Array.isArray(value) ? value : [String(value)] };
    }
    return { answers };
  }

  const accepted = message.decision === 'accept' || message.decision === 'acceptForSession';
  if (request.method === 'item/permissions/requestApproval') {
    return {
      permissions: accepted ? request.params.permissions : {},
      scope: message.decision === 'acceptForSession' ? 'session' : 'turn',
    };
  }
  if (request.method === 'execCommandApproval' || request.method === 'applyPatchApproval') {
    return { decision: accepted ? (message.decision === 'acceptForSession' ? 'approved_for_session' : 'approved') : 'denied' };
  }
  return { decision: accepted ? message.decision : 'decline' };
}
