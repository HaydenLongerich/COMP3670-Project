// Plain data shapes sent between client and server.
// Keep these in sync with the DB schema once it exists.

export type UserId = string;
export type RoomId = string;

export interface PublicUser {
  id: UserId;
  username: string;
}

export interface ChatMessage {
  id: string;
  roomId: RoomId;
  sender: PublicUser;
  body: string;
  sentAt: string; // ISO timestamp
}

/** Games the site knows about: chess from the plan, plus the five from Adam's design doc. */
export type GameType = 'connect4' | 'chess' | 'tictactoe' | 'hangman' | 'battleship' | 'trivia';

export interface GameInvite {
  inviteId: string;
  roomId: RoomId;
  gameType: GameType;
  from: PublicUser;
}

/** Generic wrapper so every game can share the same events. */
export interface GameStateMessage<S = unknown> {
  matchId: string;
  gameType: GameType;
  state: S;
  over: boolean;
  winnerId?: UserId;
}
