import { WebSocket } from 'ws';
import { CodexClient } from '../lib/codex-client.js';

const socketUrl = process.env.THREADWING_SOCKET || 'ws://127.0.0.1:4500/ws';
const timeoutMs = 120_000;
const client = new CodexClient();
const socket = new WebSocket(socketUrl);
let threadId;
let timer;

try {
  await waitForSocket(socket);
  const completion = waitForCompletion(socket, () => threadId);
  await client.start();

  const started = await client.request('thread/start', { cwd: process.cwd() });
  threadId = started.thread.id;
  const finished = waitForTurn(client, threadId);
  await client.request('turn/start', {
    threadId,
    input: [{ type: 'text', text: 'Reply with exactly THREADWING_COMPLETION_OK.' }],
    effort: 'low',
  });

  await Promise.all([finished, completion]);
  console.log(`Cross-process completion received for ${threadId}`);
} catch (error) {
  console.error(`Completion monitor test failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  clearTimeout(timer);
  if (threadId) {
    try {
      await client.request('thread/archive', { threadId });
    } catch (error) {
      console.error(`Could not archive test task ${threadId}: ${error.message}`);
      process.exitCode = 1;
    }
  }
  socket.close();
  client.close();
}

function waitForSocket(webSocket) {
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out connecting to ThreadWing')), timeoutMs);
    webSocket.once('open', () => {
      clearTimeout(timer);
      resolve();
    });
    webSocket.once('error', reject);
  });
}

function waitForCompletion(webSocket, getThreadId) {
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out waiting for thread.completed')), timeoutMs);
    webSocket.on('message', (data) => {
      const message = JSON.parse(data.toString());
      if (message.type !== 'thread.completed' || message.thread?.id !== getThreadId()) return;
      clearTimeout(timer);
      resolve(message);
    });
  });
}

function waitForTurn(codex, expectedThreadId) {
  return new Promise((resolve, reject) => {
    codex.on('notification', ({ method, params = {} }) => {
      if (method !== 'turn/completed' || params.threadId !== expectedThreadId) return;
      if (params.turn.status === 'failed') reject(new Error(params.turn.error?.message || 'External turn failed'));
      else resolve();
    });
  });
}
