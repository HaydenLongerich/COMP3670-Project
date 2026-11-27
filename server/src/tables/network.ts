import type { Socket as TcpSocket } from 'node:net';
import { networkInterfaces } from 'node:os';
import type { ConnectionInfo } from '@group22/shared';
import { config } from '../config';
import type { AppSocket } from '../socket';

const isPrivate = (ip: string) =>
  ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);

/**
 * This machine's LAN IPv4 addresses, home-network ones (192.168.x.x, 10.x.x.x,
 * 172.16-31.x.x) first (Lect5 slide 33). Another device on the same Wi-Fi reaches the
 * server at one of these; "localhost" only ever means "this same computer".
 */
export function lanAddresses(): string[] {
  const found: string[] = [];
  for (const nets of Object.values(networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.family === 'IPv4' && !net.internal) found.push(net.address);
    }
  }
  return found.sort((a, b) => Number(isPrivate(b)) - Number(isPrivate(a)));
}

/** "::ffff:192.168.1.40" (IPv4 written as IPv6) -> "192.168.1.40". */
const plainIp = (ip: string | undefined) => (ip ?? '?').replace(/^::ffff:/, '');

/**
 * The TCP connection under this Socket.IO socket. After the upgrade it's the WebSocket's
 * own connection; before that, the long-polling request's.
 */
function tcpConnection(socket: AppSocket): TcpSocket {
  const transport = socket.conn.transport as unknown as { socket?: { _socket?: TcpSocket } };
  return transport.socket?._socket ?? socket.request.socket;
}

/**
 * Both ends of this player's connection as the server sees it: the 4-tuple
 * (client IP, client port, server IP, server port) that TCP uses to tell connections
 * apart (TCP demux, Lect4 slides 17-18).
 */
export function connectionInfo(socket: AppSocket): ConnectionInfo {
  const tcp = tcpConnection(socket);
  return {
    client: { address: plainIp(tcp.remoteAddress), port: tcp.remotePort ?? 0 },
    server: { address: plainIp(tcp.localAddress), port: tcp.localPort ?? 0 },
    // `npm run dev`: the browser talks to Vite on 5173, and Vite forwards to us (it adds
    // this header). The 4-tuple above is then Vite's connection to us, not the browser's.
    viaProxy: socket.request.headers['x-forwarded-for'] !== undefined,
    transport: socket.conn.transport.name,
    lanAddresses: lanAddresses(),
    serverPort: config.port,
  };
}
