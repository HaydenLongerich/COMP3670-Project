// `npm run lan`: play with phones and laptops on the same Wi-Fi.
//
// `npm run lan` builds the site first, then runs this, which starts the production server.
// That one Node process serves the page, the API and the WebSocket on one port, and listens on
// every network interface, so other devices can reach it. This prints the link they open.
//
// Another device finds this laptop by its IP address on the Wi-Fi plus the server's port
// (addressing processes, Lect2 slide 8). The Wi-Fi router gave the laptop that address with
// DHCP (Lect5 slides 28-31), so it can change from day to day: use the link printed each time.
// It's a private address on the router's subnet (Lect5 slides 22-23), so it only works inside
// that network; from outside, NAT hides it (Lect5 slide 33).
//
// Run with `node --import tsx` so it can reuse lanAddresses() from the game server.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanAddresses } from '../server/src/tables/network.ts';

const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server');

// The same command as `npm start`, in production mode (it then serves the built client too).
const server = spawn(process.execPath, ['--env-file-if-exists=.env', 'dist/index.js'], {
  cwd: serverDir,
  env: { ...process.env, NODE_ENV: 'production' },
  stdio: ['inherit', 'pipe', 'pipe'],
});

let shown = false;
server.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  // The server prints "[server] listening on http://localhost:<port>" once it's ready.
  const port = /listening on http:\/\/localhost:(\d+)/.exec(chunk.toString())?.[1];
  if (port && !shown) {
    shown = true;
    printLinks(port);
  }
});

let busyPort = null;
server.stderr.on('data', (chunk) => {
  process.stderr.write(chunk);
  // Only one program can listen on a port at a time.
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
// Ctrl+C reaches both processes; just wait for the server to stop.
process.on('SIGINT', () => {});

function printLinks(port) {
  const ips = lanAddresses();
  const lines = ['', 'Game Lounge is running in LAN mode.', ''];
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
