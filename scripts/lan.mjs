import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanAddresses } from '../server/src/tables/network.ts';

const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server');

//Start server
const server = spawn(process.execPath, ['--env-file-if-exists=.env', 'dist/index.js'], {
  cwd: serverDir,
  env: { ...process.env, NODE_ENV: 'production' },
  stdio: ['inherit', 'pipe', 'pipe'],
});

let shown = false;
server.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  const port = /listening on http:\/\/localhost:(\d+)/.exec(chunk.toString())?.[1];
  if (port && !shown) {
    shown = true;
    printLinks(port);
  }
});

let busyPort = null;
server.stderr.on('data', (chunk) => {
  process.stderr.write(chunk);
  busyPort ??= /EADDRINUSE.*?:(\d+)/.exec(chunk.toString())?.[1] ?? null;
});

server.on('exit', (code, signal) => {
  if (busyPort) {
    console.error(
      `\nPort ${busyPort} is already in use. Is the server already running somewhere else ` +
        '(npm run dev, npm start or another npm run lan)? Stop it, then try again.',
    );
  }
  process.exit(code ?? (signal ? 1 : 0));
});
process.on('SIGINT', () => {});

//show links
function printLinks(port) {
  const ips = lanAddresses();
  const lines = ['', 'Handshake is running in LAN mode.', ''];
  lines.push(`  On this laptop:    http://localhost:${port}/play`);
  if (ips.length === 0) {
    lines.push('  On the Wi-Fi:      no network address found. Connect to Wi-Fi first.');
  } else {
    for (const ip of ips) lines.push(`  On the same Wi-Fi: http://${ip}:${port}/play`);
  }
  lines.push(
    '',
    'Other devices must be on the same Wi-Fi as this laptop. If Windows asks whether',
    'Node.js may use the network, allow it (README: "Play on your Wi-Fi").',
    'Press Ctrl+C to stop.',
    '',
  );
  console.log(lines.join('\n'));
}
