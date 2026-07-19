import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CodexClient } from './lib/codex-client.js';
import { Controller } from './lib/controller.js';
import { createControllerServer, getNetworkAddresses } from './lib/static-server.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.THREADWING_PORT || 4500);
const host = process.env.THREADWING_HOST || '0.0.0.0';
const workspace = path.resolve(process.env.THREADWING_CWD || currentDir);

const codex = new CodexClient();
codex.on('log', (message) => console.error(`[codex] ${message}`));

try {
  const info = await codex.start();
  const controller = new Controller(codex, { cwd: workspace });
  const server = createControllerServer({
    publicDir: path.join(currentDir, 'public'),
    controller,
  });

  server.listen(port, host, () => {
    console.log(`ThreadWing connected to ${info.userAgent}`);
    console.log(`Codex 运行时：${codex.command}`);
    console.log(`本机预览：http://127.0.0.1:${port}`);
    for (const { name, address } of getNetworkAddresses()) {
      console.log(`${name}：http://${address}:${port}`);
    }
  });

  const shutdown = () => {
    server.close();
    codex.close();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error(`ThreadWing failed to start: ${error.message}`);
  codex.close();
  process.exitCode = 1;
}
