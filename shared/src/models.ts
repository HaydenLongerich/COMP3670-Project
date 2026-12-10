export type UserId = string;
export type RoomId = string;

//Users and chat
export interface PublicUser {
  id: UserId;
  username: string;
}

export interface ChatMessage {
  id: string;
  roomId: RoomId;
  sender: PublicUser;
  body: string;
  sentAt: string;
}

export interface ChatRoomSummary {
  id: RoomId;
  type: 'dm' | 'group';
  name: string | null;
  peer: PublicUser | null;
  latestMessage: ChatMessage | null;
  unread: number;
}

export type GroupRole = 'owner' | 'admin' | 'member';

export interface GroupMember extends PublicUser {
  role: GroupRole;
}

export interface ChatGroupInfo {
  name: string;
  createdAt: string;
  viewerId: UserId;
  members: GroupMember[];
}

export type ChatGroupUpdate =
  | { action: 'rename'; name: string }
  | { action: 'add' | 'remove'; userId: UserId }
  | { action: 'role'; userId: UserId; role: 'admin' | 'member' };

export type GameType =
  'connect4' | 'chess' | 'tictactoe' | 'hangman' | 'battleship' | 'trivia' | 'sos';
