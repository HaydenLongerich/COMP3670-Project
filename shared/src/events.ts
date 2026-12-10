import type { ChatMessage, PublicUser, RoomId, UserId } from './models';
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

export type Ack<T = undefined> = (
  res: { ok: true; data: T } | { ok: false; error: string },
) => void;

//Client events
export interface ClientToServerEvents {
  'system:ping': (clientSentAt: number, ack: (serverTime: number) => void) => void;

  'chat:send': (payload: { roomId: RoomId; body: string }, ack: Ack<ChatMessage>) => void;
  'chat:read': (roomId: RoomId) => void;

  'lobby:watch': (ack: TableAck<TableSummary[]>) => void;
  'lobby:unwatch': () => void;
  'table:host': (ack: TableAck<TableView>) => void;
  'table:join': (code: string, ack: TableAck<TableView>) => void;
  'table:leave': (ack: TableAck) => void;
  'table:propose': (proposal: Proposal, ack: TableAck) => void;
  'table:respond': (accept: boolean, ack: TableAck) => void;
  'table:cancel': (ack: TableAck) => void;
  'table:move': (move: GameMove, ack: TableAck) => void;
  'table:forfeit': (ack: TableAck) => void;
  'table:privacy': (friendsOnly: boolean, ack: TableAck) => void;
  'table:invite': (userId: UserId, ack: TableAck<TableView>) => void;
  'table:inviteChat': (roomId: RoomId, ack: TableAck<TableView>) => void;
  'table:mine': (ack: TableAck<FriendPresence['table']>) => void;
  'net:info': (ack: (info: ConnectionInfo) => void) => void;

  'friends:list': (ack: TableAck<FriendsView>) => void;
  'friends:request': (username: string, ack: TableAck<FriendsView>) => void;
  'friends:respond': (
    answer: { userId: UserId; accept: boolean },
    ack: TableAck<FriendsView>,
  ) => void;
  'friends:cancel': (userId: UserId, ack: TableAck<FriendsView>) => void;
  'friends:remove': (userId: UserId, ack: TableAck<FriendsView>) => void;
}

//server events
export interface ServerToClientEvents {
  'chat:message': (message: ChatMessage) => void;
  'chat:rooms-changed': () => void;

  'lobby:tables': (tables: TableSummary[]) => void;
  'table:state': (view: TableView) => void;
  'table:notice': (notice: Notice) => void;
  'table:invited': (invite: TableInvite) => void;

  'friends:update': (view: FriendsView) => void;
  'friends:notice': (notice: Notice) => void;

  'system:error': (message: string) => void;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InterServerEvents {}

export interface SocketData {
  user: PublicUser;
  sessionId: string;
}

export const SOCKET_NOT_LOGGED_IN = 'not logged in';
