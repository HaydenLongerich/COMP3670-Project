// Typed Socket.IO contract shared by client and server.
// Add a new event here FIRST, then implement it on both sides.
import type {
  ChatMessage,
  GameInvite,
  GameStateMessage,
  GameType,
  PublicUser,
  RoomId,
  UserId,
} from './models';
import type { FriendPresence, FriendsView } from './friends';
import type {
  ConnectionInfo,
  GameMove,
  Notice,
  Proposal,
  TableAck,
  TableInvite,
  TableSummary,
  TableView,
} from './tables';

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
  /** You have seen everything in this chat so far (clears its unread dot on all your tabs). */
  'chat:read': (roomId: RoomId) => void;

  'game:invite': (payload: { roomId: RoomId; gameType: GameType }, ack: Ack<GameInvite>) => void;
  'game:accept': (inviteId: string, ack: Ack) => void;
  'game:move': (payload: { matchId: string; move: unknown }, ack: Ack) => void;

  // Local multiplayer tables (tables.ts). Separate from the chat-room game:* events above,
  // so they can be joined up with rooms later. Replies carry HTTP-style status codes.
  /** Start getting the list of tables (lobby:tables) whenever it changes. */
  'lobby:watch': (ack: TableAck<TableSummary[]>) => void;
  'lobby:unwatch': () => void;
  /** Open a new table and sit in seat 0. */
  'table:host': (ack: TableAck<TableView>) => void;
  /** Take the free seat, or get your seat back after a refresh. */
  'table:join': (code: string, ack: TableAck<TableView>) => void;
  'table:leave': (ack: TableAck) => void;
  /** Ask the other player to play a game, end the series, or start a new one. */
  'table:propose': (proposal: Proposal, ack: TableAck) => void;
  /** Accept or decline the other player's proposal. */
  'table:respond': (accept: boolean, ack: TableAck) => void;
  /** Withdraw your own proposal. */
  'table:cancel': (ack: TableAck) => void;
  'table:move': (move: GameMove, ack: TableAck) => void;
  /** Give up the current game (the other player gets its points). */
  'table:forfeit': (ack: TableAck) => void;
  /** Friends only (true, the default) or anyone with the code (false) can take the free seat. */
  'table:privacy': (friendsOnly: boolean, ack: TableAck) => void;
  /** Invite a friend to your table. Not at a table yet? One is opened for you first. */
  'table:invite': (userId: UserId, ack: TableAck<TableView>) => void;
  /** Invite everyone in one of your chats to your table (friends or not). Opens one if needed. */
  'table:inviteChat': (roomId: RoomId, ack: TableAck<TableView>) => void;
  /** The table you're sitting at (code, game, free seat), or null. Lets every page remind you. */
  'table:mine': (ack: TableAck<FriendPresence['table']>) => void;
  /** Your connection's 4-tuple and the server's LAN addresses. */
  'net:info': (ack: (info: ConnectionInfo) => void) => void;

  /** Your friends, and the friend requests you sent and received. */
  'friends:list': (ack: TableAck<FriendsView>) => void;
  /** Ask a player to be friends, by username (accepts theirs if they already asked you). */
  'friends:request': (username: string, ack: TableAck<FriendsView>) => void;
  /** Accept or decline a request someone sent you. */
  'friends:respond': (
    answer: { userId: UserId; accept: boolean },
    ack: TableAck<FriendsView>,
  ) => void;
  /** Take back a request you sent. */
  'friends:cancel': (userId: UserId, ack: TableAck<FriendsView>) => void;
  /** Stop being friends. */
  'friends:remove': (userId: UserId, ack: TableAck<FriendsView>) => void;
}

/** Events the server pushes to clients. */
export interface ServerToClientEvents {
  'chat:message': (message: ChatMessage) => void;
  'chat:rooms-changed': () => void;
  'room:presence': (payload: { roomId: RoomId; online: PublicUser[] }) => void;

  'game:invited': (invite: GameInvite) => void;
  'game:state': (state: GameStateMessage) => void;

  /** The list of tables changed (sent to everyone watching the lobby). */
  'lobby:tables': (tables: TableSummary[]) => void;
  /** Your view of your table. Each player gets their own, so hidden info stays hidden. */
  'table:state': (view: TableView) => void;
  /** Short message for a toast, e.g. "Mimi said no to Battleship". */
  'table:notice': (notice: Notice) => void;
  /** A friend invited you to their table. */
  'table:invited': (invite: TableInvite) => void;

  /** Your friends list changed: a request, an answer, or a friend came online or sat down. */
  'friends:update': (view: FriendsView) => void;
  /** Short message for a toast, e.g. "Mimi sent you a friend request". */
  'friends:notice': (notice: Notice) => void;

  'system:error': (message: string) => void;
}

/** Server-to-server events (unused unless we scale to multiple Node processes). */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InterServerEvents {}

/**
 * Per-socket data attached on the server. Set by the login check when the socket
 * connects, so every handler can rely on knowing who sent an event.
 */
export interface SocketData {
  user: PublicUser;
  /** The login session (sessionID cookie) this socket belongs to. */
  sessionId: string;
}

/** Error message the server sends when a socket connects without a valid login. */
export const SOCKET_NOT_LOGGED_IN = 'not logged in';
