import { CodexClient } from '../lib/codex-client.js';

const client = new CodexClient();
let timer;

try {
  await client.start();
  const started = await client.request('thread/start', {
    cwd: process.cwd(),
    ephemeral: true,
  });

  const threadId = started.thread.id;
  let answer = '';
  const completed = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('等待 Codex 回复超时')), 120_000);
    client.on('notification', ({ method, params = {} }) => {
      if (params.threadId !== threadId) return;
      if (method === 'item/agentMessage/delta') answer += params.delta;
      if (method === 'turn/completed') {
        if (params.turn.status === 'failed') reject(new Error(params.turn.error?.message || 'Codex 回合失败'));
        else resolve();
      }
    });
  });

  await client.request('turn/start', {
    threadId,
    input: [{ type: 'text', text: '只回复 CONNECTED' }],
    effort: 'low',
  });
  await completed;
  clearTimeout(timer);

  if (!answer.includes('CONNECTED')) throw new Error(`意外回复：${answer || '(空)'}`);
  console.log(`协议联通成功：${answer.trim()}`);
} catch (error) {
  clearTimeout(timer);
  console.error(`协议测试失败：${error.message}`);
  process.exitCode = 1;
} finally {
  client.close();
}
