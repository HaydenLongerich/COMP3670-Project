import type { Socket as TcpSocket } from 'node:net';
import { networkInterfaces } from 'node:os';
import type { ConnectionInfo } from '@group22/shared';
import { config } from '../config';
import type { AppSocket } from '../socket';

const isPrivate = (ip: string) =>
  ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);

export function lanAddresses(): string[] {
  const found: string[] = [];
  for (const nets of Object.values(networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.family === 'IPv4' && !net.internal) found.push(net.address);
    }
  }
  return found.sort((a, b) => Number(isPrivate(b)) - Number(isPrivate(a)));
}

const plainIp = (ip: string | undefined) => (ip ?? '?').replace(/^::ffff:/, '');

function tcpConnection(socket: AppSocket): TcpSocket {
  const transport = socket.conn.transport as unknown as { socket?: { _socket?: TcpSocket } };
  return transport.socket?._socket ?? socket.request.socket;
}

//Connection info
export function connectionInfo(socket: AppSocket): ConnectionInfo {
  const tcp = tcpConnection(socket);
  return {
    client: { address: plainIp(tcp.remoteAddress), port: tcp.remotePort ?? 0 },
    server: { address: plainIp(tcp.localAddress), port: tcp.localPort ?? 0 },
    viaProxy: socket.request.headers['x-forwarded-for'] !== undefined,
    transport: socket.conn.transport.name,
    lanAddresses: lanAddresses(),
    serverPort: config.port,
  };
}
