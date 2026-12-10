import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const HOST = 'delta.cs.uwindsor.ca';
const REMOTE_DIR = 'COMP3670-Project';
const port = process.env.DELTA_PORT ?? '36722';
const savedUserFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.delta-user');

if (!/^\d+$/.test(port)) {
  console.error(`DELTA_PORT must be a number, got "${port}".`);
  process.exit(1);
}

//login helpers
async function getUwinId() {
  if (process.env.UWIN_ID) return process.env.UWIN_ID.trim();
  if (existsSync(savedUserFile)) return readFileSync(savedUserFile, 'utf8').trim();

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const id = (await rl.question('Your UWinID (the part before @uwindsor.ca): ')).trim();
  rl.close();
  if (!/^[A-Za-z0-9._-]+$/.test(id)) {
    console.error('That does not look like a UWinID.');
    process.exit(1);
  }
  writeFileSync(savedUserFile, id + '\n');
  console.log(`Saved to .delta-user (not committed). Delete that file to change it.`);
  return id;
}

function canReach(host, portNumber, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port: portNumber });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

const user = await getUwinId();

process.stdout.write(`Checking that ${HOST} is reachable... `);
if (!(await canReach(HOST, 22))) {
  console.log('no.');
  console.error(
    `\nCan't reach ${HOST}. Connect the UWindsor GlobalProtect VPN (portal: networklogin.uwindsor.ca), then try again.`,
  );
  process.exit(1);
}
console.log('yes.');

//connect over ssh
const remote =
  `bash -lc 'test -d ~/${REMOTE_DIR}/.git || { echo; echo Delta is not set up yet: see README, section Hosting on Delta.; exit 3; }; ` +
  `cd ~/${REMOTE_DIR} && SERVER_PORT=${port} bash scripts/delta/start.sh'`;

console.log(`Logging in to ${HOST} as ${user} (enter your UWindsor password if asked)...`);

const ssh = spawn('ssh', ['-t', `${user}@${HOST}`, remote], { stdio: 'inherit' });

process.on('SIGINT', () => {});

ssh.on('error', (err) => {
  console.error(
    `Could not run ssh: ${err.message}. Windows 10/11 and macOS include it by default.`,
  );
  process.exit(1);
});
ssh.on('exit', (code) => {
  if (code !== 3 && code !== 255) console.log('\nServer stopped.');
  process.exit(code ?? 0);
});
