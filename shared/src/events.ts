// Typed Socket.IO contract shared by client and server.
// Add a new event here FIRST, then implement it on both sides.
import type {
  ChatMessage,
  GameInvite,
  GameStateMessage,
  GameType,
  PublicUser,
  RoomId,
} from './models';

/** Standard acknowledgement shape for client -> server requests. */
export type Ack<T = undefined> = (
  res: { ok: true; data: T } | { ok: false; error: string },
) => void;

/** Events the client sends to the server. */
export interface ClientToServerEvents {
  /** Round-trip latency check. Server acks immediately with its timestamp. */
  'system:ping': (clientSentAt: number, ack: (serverTime: number) => void) => void;

  'room:join': (roomId: RoomId, ack: Ack) => void;
  'room:leave': (roomId: RoomId) => void;

  'chat:send': (payload: { roomId: RoomId; body: string }, ack: Ack<ChatMessage>) => void;

  'game:invite': (payload: { roomId: RoomId; gameType: GameType }, ack: Ack<GameInvite>) => void;
  'game:accept': (inviteId: string, ack: Ack) => void;
  'game:move': (payload: { matchId: string; move: unknown }, ack: Ack) => void;
}

/** Events the server pushes to clients. */
export interface ServerToClientEvents {
  'chat:message': (message: ChatMessage) => void;
  'room:presence': (payload: { roomId: RoomId; online: PublicUser[] }) => void;

  'game:invited': (invite: GameInvite) => void;
  'game:state': (state: GameStateMessage) => void;

  'system:error': (message: string) => void;
}

/** Server-to-server events (unused unless we scale to multiple Node processes). */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InterServerEvents {}

/** Per-socket data attached on the server (filled in by auth later). */
export interface SocketData {
  user?: PublicUser;
}
