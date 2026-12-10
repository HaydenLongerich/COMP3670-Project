import {
  MAX_SEATS,
  TABLE_GAMES,
  describeBattleshipOptions,
  describeHangmanOptions,
  describeSosOptions,
  type FriendPresence,
  type CurrentGame,
  type Notice,
  type PendingProposal,
  type Proposal,
  type PublicUser,
  type ResultReason,
  type Seat,
  type SeriesResult,
  type TableGame,
  type TableInvite,
  type TablePlayer,
  type TableStatus,
  type TableSummary,
  type TableView,
  type UserId,
} from '@group22/shared';
import { newTableCode, normalizeTableCode } from './codes';
import { RequestError } from '../replies';
import { isRecord, type EngineContext } from './engine';
import { engineFor, type AnyEngine } from './registry';

export class TableError extends RequestError {}

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface TableOutbox {
  state(userId: UserId, view: TableView): void;
  notice(userId: UserId, notice: Notice): void;
  lobby(userId: UserId, tables: TableSummary[]): void;
  invite(userId: UserId, invite: TableInvite): void;
}

export interface TableOptions {
  clock?: Clock;
  random?: () => number;
  engines?: (game: TableGame) => AnyEngine | undefined;
  onActivity?: (userId: UserId) => void;
  friends?: { areFriends(a: UserId, b: UserId): boolean };
  onGameFinished?: (result: GameResult) => void;
}

export interface GameResult {
  game: TableGame;
  playerIds: UserId[];
  winnerId: UserId | null;
  reason: ResultReason;
  startedAt: number;
  endedAt: number;
}

//Timeouts
export const OFFLINE_GRACE_MS = 3_000;
export const DISCONNECT_FORFEIT_MS = 45_000;
export const EMPTY_TABLE_TTL_MS = 10 * 60_000;

interface Player {
  seat: Seat;
  user: PublicUser;
  points: number;
  dropTimer: unknown;
}

interface Game {
  game: TableGame;
  id: number;
  state: unknown;
  over: boolean;
  winner: Seat | null;
  reason: ResultReason | null;
  timer: unknown;
  playerIds: UserId[];
  startedAt: number;
  out: Set<Seat>;
}

interface Table {
  code: string;
  seq: number;
  players: (Player | null)[];
  ended: boolean;
  proposal: PendingProposal | null;
  history: SeriesResult[];
  game: Game | null;
  gamesStarted: number;
  cleanupTimer: unknown;
  friendsOnly: boolean;
  invited: Set<UserId>;
}

//table manager
export class TableManager {
  private readonly tables = new Map<string, Table>();
  private readonly seatOf = new Map<UserId, string>();
  private readonly socketCount = new Map<UserId, number>();
  private readonly offlineTimers = new Map<UserId, unknown>();
  private readonly clock: Clock;
  private readonly random: () => number;
  private readonly engines: (game: TableGame) => AnyEngine | undefined;
  private readonly onActivity: (userId: UserId) => void;
  private readonly friends: TableOptions['friends'];
  private readonly onGameFinished: (result: GameResult) => void;
  private readonly lobbyWatchers = new Map<UserId, number>();
  private readonly lastLobby = new Map<UserId, string>();
  private readonly known = new Map<UserId, PublicUser>();

  constructor(
    private readonly out: TableOutbox,
    options: TableOptions = {},
  ) {
    this.clock = options.clock ?? realClock;
    this.random = options.random ?? Math.random;
    this.engines = options.engines ?? engineFor;
    this.onActivity = options.onActivity ?? (() => {});
    this.friends = options.friends;
    this.onGameFinished = options.onGameFinished ?? (() => {});
  }

  //Connections
  connected(user: PublicUser): void {
    this.known.set(user.id, user);
    const count = (this.socketCount.get(user.id) ?? 0) + 1;
    this.socketCount.set(user.id, count);

    const pending = this.offlineTimers.get(user.id);
    if (pending !== undefined) {
      this.clockClear(pending);
      this.offlineTimers.delete(user.id);
      return;
    }
    if (count > 1) return;
    this.onActivity(user.id);

    const found = this.find(user.id);
    if (!found) return;
    const { table, player } = found;
    this.clockClear(player.dropTimer);
    player.dropTimer = null;
    this.cancelCleanup(table);
    this.tellOthers(table, player.seat, `${user.username} is back.`, 'good');
    this.broadcast(table);
  }

  disconnected(user: PublicUser): void {
    const count = (this.socketCount.get(user.id) ?? 1) - 1;
    if (count > 0) {
      this.socketCount.set(user.id, count);
      return;
    }
    this.socketCount.delete(user.id);
    const timer = this.clock.setTimeout(() => {
      this.offlineTimers.delete(user.id);
      this.wentOffline(user);
    }, OFFLINE_GRACE_MS);
    this.offlineTimers.set(user.id, timer);
  }

  private wentOffline(user: PublicUser): void {
    this.onActivity(user.id);
    const found = this.find(user.id);
    if (!found) return;
    const { table, player } = found;
    const others = this.seated(table).filter((p) => p !== player && this.isOnline(p.user.id));
    if (others.length > 0) {
      if (this.inGame(table, player.seat)) {
        const game = table.game!;
        player.dropTimer = this.clock.setTimeout(
          () => this.dropTimeout(table, player, game.id),
          DISCONNECT_FORFEIT_MS,
        );
        const secs = DISCONNECT_FORFEIT_MS / 1000;
        const or = game.playerIds.length === 2 ? 'you win' : "they're out of this game";
        const text = `${user.username} disconnected. Back within ${secs}s or ${or}.`;
        for (const other of others) this.tell(other, text, 'bad');
      } else {
        for (const other of others) this.tell(other, `${user.username} went offline.`, 'info');
      }
    }
    if (table.players.every((p) => !p || !this.isOnline(p.user.id))) this.scheduleCleanup(table);
    this.broadcast(table);
  }

  //joining tables
  host(user: PublicUser): TableView {
    this.leaveForNewTable(user);
    const table: Table = {
      code: newTableCode((code) => this.tables.has(code)),
      seq: 0,
      players: Array.from({ length: MAX_SEATS }, () => null),
      ended: false,
      proposal: null,
      history: [],
      game: null,
      gamesStarted: 0,
      cleanupTimer: null,
      friendsOnly: this.friends !== undefined,
      invited: new Set(),
    };
    this.tables.set(table.code, table);
    this.sit(table, 0, user);
    this.broadcast(table);
    return this.viewFor(table, 0);
  }

  join(user: PublicUser, rawCode: unknown): TableView {
    const code = normalizeTableCode(rawCode);
    if (!code) throw new TableError(400, 'Room codes are 4 letters or numbers, like K7QD.');
    const table = this.tables.get(code);
    if (!table) {
      const why = 'It may have closed, or the server restarted.';
      throw new TableError(404, `Room ${code} doesn't exist. ${why}`);
    }

    const mine = table.players.find((p) => p?.user.id === user.id);
    if (mine) return this.viewFor(table, mine.seat);

    const free = table.players.indexOf(null);
    if (free === -1) throw new TableError(409, `Room ${code} is full (${MAX_SEATS} players).`);
    if (this.isPlaying(table)) {
      throw new TableError(409, `Room ${code} is in the middle of a game. Join when it ends.`);
    }
    const host = this.seated(table)[0];
    if (host && !this.mayJoin(table, user.id)) {
      throw new TableError(403, `Room ${code} is for ${host.user.username}'s friends only.`);
    }
    this.leaveForNewTable(user);

    if (table.ended) this.resetSeries(table);
    table.proposal = null;
    const seat = free;
    this.sit(table, seat, user);
    this.tellOthers(table, seat, `${user.username} joined. Pick a game!`, 'good');
    this.broadcast(table);
    return this.viewFor(table, seat);
  }

  leave(user: PublicUser): void {
    const found = this.find(user.id);
    if (!found) return;
    const { table, player } = found;
    this.seatOf.delete(user.id);

    const others = this.seated(table).filter((p) => p !== player);
    if (others.length > 0 && this.inGame(table, player.seat)) {
      this.quitGame(table, player.seat, 'forfeit');
    }
    this.clockClear(player.dropTimer);
    table.players[player.seat] = null;
    table.proposal = null;
    for (const result of table.history) if (result.winner === player.seat) result.winner = null;
    this.onActivity(user.id);

    if (others.length === 0) {
      this.deleteTable(table);
      return;
    }
    if (!this.isPlaying(table)) this.closeGaps(table);
    if (others.length === 1 && table.history.length > 0) table.ended = true;
    for (const other of others) this.tell(other, `${user.username} left the room.`, 'info');
    this.broadcast(table);
  }

  //Game proposals
  propose(user: PublicUser, raw: unknown): void {
    const { table, player } = this.mustFind(user.id);
    const proposal = parseProposal(raw);
    if (!proposal) throw new TableError(400, 'Bad proposal.');
    if (this.seated(table).length < 2) throw new TableError(409, 'Wait for someone to join first.');

    const status = this.status(table);
    if (proposal.kind === 'play') {
      if (status === 'playing') throw new TableError(409, 'Finish the current game first.');
      if (status === 'ended')
        throw new TableError(409, 'The series is over. Start a new one first.');
      const engine = this.engines(proposal.game);
      if (!engine) {
        throw new TableError(400, `${TABLE_GAMES[proposal.game].name} isn't ready yet.`);
      }
      const tooMany = this.tooManyFor(table, proposal.game);
      if (tooMany) throw new TableError(409, tooMany);
      if (engine.parseOptions) {
        const options = engine.parseOptions(isRecord(raw) ? raw.options : undefined);
        if (options === null) throw new TableError(400, 'Bad game settings.');
        (proposal as { options?: unknown }).options = options;
      }
    } else if (proposal.kind === 'end') {
      if (status === 'ended') throw new TableError(409, 'The series has already ended.');
    } else if (status !== 'ended') {
      throw new TableError(409, 'The series is still going.');
    }

    if (table.proposal && table.proposal.by !== player.seat) {
      const text = `${user.username} suggested ${describe(proposal, table)} instead.`;
      this.tellOthers(table, player.seat, text, 'info');
    }
    table.proposal = { by: player.seat, proposal, accepted: [] };
    this.broadcast(table);
  }

  respond(user: PublicUser, accept: unknown): void {
    const { table, player } = this.mustFind(user.id);
    if (typeof accept !== 'boolean') throw new TableError(400, 'Answer yes or no.');
    const pending = table.proposal;
    if (!pending) throw new TableError(409, 'There is nothing to answer.');
    if (pending.by === player.seat) {
      throw new TableError(403, 'Wait for the others to answer.');
    }
    if (pending.accepted.includes(player.seat)) {
      throw new TableError(409, 'You already said yes. Waiting for the others.');
    }

    if (accept !== true) {
      table.proposal = null;
      const text = `${user.username} said no to ${describe(pending.proposal, table)}.`;
      this.tellOthers(table, player.seat, text, 'bad');
      this.broadcast(table);
      return;
    }

    pending.accepted.push(player.seat);
    const waiting = this.seated(table).some(
      (p) => p.seat !== pending.by && !pending.accepted.includes(p.seat),
    );
    if (waiting) {
      this.broadcast(table);
      return;
    }

    table.proposal = null;
    const proposal = pending.proposal;
    const tooMany = proposal.kind === 'play' && this.tooManyFor(table, proposal.game);
    if (tooMany) {
      this.broadcast(table);
      throw new TableError(409, tooMany);
    }
    if (proposal.kind === 'play') this.startGame(table, proposal.game, proposal.options);
    else if (proposal.kind === 'end') this.endSeries(table);
    else this.resetSeries(table);
    this.broadcast(table);
  }

  cancel(user: PublicUser): void {
    const { table, player } = this.mustFind(user.id);
    if (table.proposal?.by !== player.seat) {
      throw new TableError(409, 'You have nothing to cancel.');
    }
    table.proposal = null;
    this.broadcast(table);
  }

  //moves
  move(user: PublicUser, raw: unknown): void {
    const { table, player } = this.mustFind(user.id);
    const game = table.game;
    if (!game || game.over || table.ended) throw new TableError(409, 'No game is running.');
    if (!isRecord(raw)) throw new TableError(400, 'Bad move.');
    if (raw.gameId !== game.id || raw.game !== game.game) {
      throw new TableError(409, 'That move was for a game that has already ended.');
    }

    const engine = this.engineOf(game);
    const move = engine.parseMove(raw.move);
    if (move === null) throw new TableError(400, 'Invalid move.');
    const refused = engine.move(game.state, player.seat, move, this.ctx());
    if (refused) throw new TableError(refused.status, refused.error);
    this.afterGameChange(table);
  }

  forfeit(user: PublicUser): void {
    const { table, player } = this.mustFind(user.id);
    if (!this.isPlaying(table)) throw new TableError(409, 'No game is running.');
    if (!this.inGame(table, player.seat)) throw new TableError(409, "You're not in this game.");
    this.quitGame(table, player.seat, 'forfeit');
    this.announceQuit(table, player, 'gave up');
    this.broadcast(table);
  }

  //Lobby
  summaries(viewerId?: UserId): TableSummary[] {
    const rank: Record<TableStatus, number> = { waiting: 0, choosing: 1, playing: 2, ended: 3 };
    return [...this.tables.values()]
      .filter((table) => table.players.some((p) => p && this.isOnline(p.user.id)))
      .filter((table) => viewerId === undefined || this.mayList(table, viewerId))
      .map((table) => ({
        code: table.code,
        players: table.players.filter((p) => p !== null).map((p) => p.user),
        status: this.status(table),
        game: this.isPlaying(table) ? table.game!.game : null,
        friendsOnly: table.friendsOnly,
      }))
      .sort((a, b) => rank[a.status] - rank[b.status] || a.code.localeCompare(b.code));
  }

  watchLobby(user: PublicUser): TableSummary[] {
    this.lobbyWatchers.set(user.id, (this.lobbyWatchers.get(user.id) ?? 0) + 1);
    const tables = this.summaries(user.id);
    this.lastLobby.set(user.id, JSON.stringify(tables));
    return tables;
  }

  unwatchLobby(user: PublicUser): void {
    const left = (this.lobbyWatchers.get(user.id) ?? 1) - 1;
    if (left > 0) {
      this.lobbyWatchers.set(user.id, left);
      return;
    }
    this.lobbyWatchers.delete(user.id);
    this.lastLobby.delete(user.id);
  }

  refreshLobby(userIds: UserId[]): void {
    for (const userId of userIds) this.publishLobbyTo(userId);
  }

  setFriendsOnly(user: PublicUser, raw: unknown): void {
    const { table, player } = this.mustFind(user.id);
    if (typeof raw !== 'boolean') throw new TableError(400, 'Choose friends only or anyone.');
    if (table.friendsOnly === raw) return;
    table.friendsOnly = raw;
    const now = raw ? 'friends only' : 'open to anyone with the code';
    this.tellOthers(table, player.seat, `${user.username} made the room ${now}.`, 'info');
    this.broadcast(table);
  }

  //invites
  invite(user: PublicUser, rawId: unknown): TableView {
    if (!this.friends) throw new TableError(409, 'Invites need the friends list.');
    if (typeof rawId !== 'string' || !/^[1-9]\d*$/.test(rawId)) {
      throw new TableError(400, 'That is not a player id.');
    }
    if (rawId === user.id) throw new TableError(400, "You can't invite yourself.");
    if (!this.friends.areFriends(user.id, rawId)) {
      throw new TableError(403, 'You can only invite your friends.');
    }
    const name = this.known.get(rawId)?.username ?? 'Your friend';
    if (!this.isOnline(rawId)) throw new TableError(409, `${name} is offline right now.`);

    let found = this.find(user.id);
    if (found?.table.players.some((p) => p?.user.id === rawId)) {
      throw new TableError(409, `${name} is already in your room.`);
    }
    if (found && !found.table.players.includes(null)) {
      throw new TableError(409, 'Your room is full.');
    }
    if (!found) {
      this.host(user);
      found = this.find(user.id)!;
    }
    this.out.invite(rawId, { from: user, code: found.table.code });
    return this.viewFor(found.table, found.player.seat);
  }

  inviteAll(user: PublicUser, userIds: UserId[]): TableView {
    let found = this.find(user.id);
    if (!found) {
      this.host(user);
      found = this.find(user.id)!;
    }
    const { table } = found;
    for (const userId of userIds) {
      if (userId === user.id || table.players.some((p) => p?.user.id === userId)) continue;
      table.invited.add(userId);
      this.out.invite(userId, { from: user, code: table.code });
      this.publishLobbyTo(userId);
    }
    return this.viewFor(table, found.player.seat);
  }

  tableCodeOf(userId: UserId): string | null {
    return this.seatOf.get(userId) ?? null;
  }

  presence(userId: UserId): FriendPresence {
    const found = this.find(userId);
    const game = found && this.isPlaying(found.table) ? found.table.game!.game : null;
    return {
      online: this.isOnline(userId),
      table: found
        ? {
            code: found.table.code,
            game,
            open: found.table.players.includes(null) && !this.isPlaying(found.table),
          }
        : null,
    };
  }

  private sit(table: Table, seat: Seat, user: PublicUser) {
    table.players[seat] = { seat, user, points: 0, dropTimer: null };
    this.seatOf.set(user.id, table.code);
    this.cancelCleanup(table);
    this.onActivity(user.id);
  }

  private leaveForNewTable(user: PublicUser) {
    const found = this.find(user.id);
    if (!found) return;
    if (this.isPlaying(found.table)) {
      throw new TableError(409, `Finish or leave your game in room ${found.table.code} first.`);
    }
    this.leave(user);
  }

  private dropTimeout(table: Table, player: Player, gameId: number) {
    player.dropTimer = null;
    if (table.players[player.seat] !== player || this.isOnline(player.user.id)) return;
    if (!this.inGame(table, player.seat) || table.game!.id !== gameId) return;
    this.quitGame(table, player.seat, 'disconnect');
    this.announceQuit(table, player, "didn't come back");
    this.broadcast(table);
  }

  private quitGame(table: Table, seat: Seat, reason: 'forfeit' | 'disconnect') {
    const game = table.game!;
    game.out.add(seat);
    const stillIn = game.playerIds.map((_, s) => s).filter((s) => !game.out.has(s));
    const engine = this.engineOf(game);
    if (stillIn.length >= 2 && engine.drop) {
      engine.drop(game.state, seat, this.ctx());
      this.settle(table);
    } else {
      this.finishGame(table, stillIn.length === 1 ? stillIn[0] : null, reason);
    }
  }

  private announceQuit(table: Table, quitter: Player, what: string) {
    const game = table.game!;
    const name = `${quitter.user.username} ${what}`;
    const winner = game.over && game.winner !== null ? table.players[game.winner] : null;
    for (const other of this.seated(table)) {
      if (other === quitter) continue;
      if (other === winner) {
        this.tell(other, `${name}. You win! (+${TABLE_GAMES[game.game].points})`, 'good');
      } else if (winner) {
        this.tell(other, `${name}. ${winner.user.username} wins.`, 'info');
      } else {
        this.tell(other, game.over ? `${name}.` : `${name} and is out of this game.`, 'info');
      }
    }
  }

  private tooManyFor(table: Table, game: TableGame): string | null {
    const { name, maxPlayers } = TABLE_GAMES[game];
    const seated = this.seated(table).length;
    if (seated <= maxPlayers) return null;
    return `${name} is for ${maxPlayers} players, and there are ${seated} of you here.`;
  }

  //Game lifecycle
  private startGame(table: Table, game: TableGame, options?: unknown) {
    const engine = this.engines(game);
    if (!engine) throw new TableError(400, `${TABLE_GAMES[game].name} isn't ready yet.`);
    this.closeGaps(table);
    const players = this.seated(table);
    if (players.length < 2) throw new TableError(409, 'Wait for a second player to join.');
    table.gamesStarted += 1;
    table.game = {
      game,
      id: table.gamesStarted,
      state: engine.create(this.ctx(), options, players.length),
      over: false,
      winner: null,
      reason: null,
      timer: null,
      playerIds: players.map((p) => p.user.id),
      startedAt: this.clock.now(),
      out: new Set(),
    };
    this.scheduleDeadline(table);
    this.tableActivity(table);
  }

  private afterGameChange(table: Table) {
    this.settle(table);
    this.broadcast(table);
  }

  private settle(table: Table) {
    const game = table.game!;
    const outcome = this.engineOf(game).outcome(game.state);
    if (outcome) this.finishGame(table, outcome.winner, outcome.winner === null ? 'draw' : 'win');
    else this.scheduleDeadline(table);
  }

  private closeGaps(table: Table) {
    const seated = this.seated(table);
    if (seated.every((player, i) => player.seat === i)) return;
    const moved = new Map<Seat, Seat>();
    seated.forEach((player, i) => {
      moved.set(player.seat, i);
      player.seat = i;
    });
    table.players = Array.from({ length: MAX_SEATS }, (_, i) => seated[i] ?? null);
    for (const result of table.history) {
      if (result.winner !== null) result.winner = moved.get(result.winner) ?? null;
    }
    if (table.game) {
      this.clockClear(table.game.timer);
      table.game = null;
    }
  }

  private finishGame(table: Table, winner: Seat | null, reason: ResultReason) {
    const game = table.game!;
    game.over = true;
    game.winner = winner;
    game.reason = reason;
    this.clockClear(game.timer);
    game.timer = null;

    const winnerPlayer = winner === null ? null : table.players[winner];
    const points = winnerPlayer && reason !== 'abandoned' ? TABLE_GAMES[game.game].points : 0;
    if (winnerPlayer) winnerPlayer.points += points;
    const winnerName = winnerPlayer?.user.username ?? null;
    table.history.push({ game: game.game, winner, winnerName, points, reason });
    this.saveResult(game);

    for (const player of table.players) {
      if (!player) continue;
      this.clockClear(player.dropTimer);
      player.dropTimer = null;
    }
    this.tableActivity(table);
  }

  private saveResult(game: Game) {
    try {
      this.onGameFinished({
        game: game.game,
        playerIds: game.playerIds,
        winnerId: game.winner === null ? null : game.playerIds[game.winner],
        reason: game.reason!,
        startedAt: game.startedAt,
        endedAt: this.clock.now(),
      });
    } catch (err) {
      console.error('[tables] could not save a game result:', err);
    }
  }

  private endSeries(table: Table) {
    if (this.isPlaying(table)) this.finishGame(table, null, 'abandoned');
    table.ended = true;
    table.proposal = null;
  }

  private resetSeries(table: Table) {
    if (table.game) this.clockClear(table.game.timer);
    table.game = null;
    table.history = [];
    table.ended = false;
    table.proposal = null;
    for (const player of table.players) if (player) player.points = 0;
  }

  private scheduleDeadline(table: Table) {
    const game = table.game;
    if (!game) return;
    this.clockClear(game.timer);
    game.timer = null;
    if (game.over) return;

    const engine = this.engineOf(game);
    const deadline = engine.nextDeadline?.(game.state) ?? null;
    if (deadline === null) return;
    game.timer = this.clock.setTimeout(
      () => {
        if (table.game !== game || game.over || !this.tables.has(table.code)) return;
        game.timer = null;
        engine.onDeadline?.(game.state, this.ctx());
        this.afterGameChange(table);
      },
      Math.max(0, deadline - this.clock.now()),
    );
  }

  private scheduleCleanup(table: Table) {
    this.cancelCleanup(table);
    table.cleanupTimer = this.clock.setTimeout(() => {
      if (table.players.every((p) => !p || !this.isOnline(p.user.id))) this.deleteTable(table);
    }, EMPTY_TABLE_TTL_MS);
  }

  private cancelCleanup(table: Table) {
    this.clockClear(table.cleanupTimer);
    table.cleanupTimer = null;
  }

  private deleteTable(table: Table) {
    if (table.game) this.clockClear(table.game.timer);
    this.cancelCleanup(table);
    for (const player of table.players) {
      if (!player) continue;
      this.clockClear(player.dropTimer);
      if (this.seatOf.get(player.user.id) === table.code) this.seatOf.delete(player.user.id);
    }
    this.tables.delete(table.code);
    this.tableActivity(table);
    this.publishLobby();
  }

  private tableActivity(table: Table) {
    for (const player of table.players) if (player) this.onActivity(player.user.id);
  }

  private status(table: Table): TableStatus {
    if (table.ended) return 'ended';
    if (this.seated(table).length < 2) return 'waiting';
    return this.isPlaying(table) ? 'playing' : 'choosing';
  }

  private isPlaying(table: Table): boolean {
    return !!table.game && !table.game.over && !table.ended;
  }

  private isOnline(userId: UserId): boolean {
    return (this.socketCount.get(userId) ?? 0) > 0 || this.offlineTimers.has(userId);
  }

  //Views
  private viewFor(table: Table, seat: Seat): TableView {
    const game = table.game;
    return {
      code: table.code,
      seq: table.seq,
      you: seat,
      players: table.players.map((player) => this.publicPlayer(player)),
      status: this.status(table),
      friendsOnly: table.friendsOnly,
      proposal: table.proposal,
      history: table.history,
      game: game
        ? ({
            game: game.game,
            id: game.id,
            view: this.engineOf(game).view(game.state, seat, { ...this.ctx(), over: game.over }),
            over: game.over,
            winner: game.winner,
            reason: game.reason,
          } as CurrentGame)
        : null,
    };
  }

  private publicPlayer(player: Player | null): TablePlayer | null {
    if (!player) return null;
    return {
      seat: player.seat,
      user: player.user,
      online: this.isOnline(player.user.id),
      points: player.points,
    };
  }

  private broadcast(table: Table) {
    table.seq += 1;
    for (const player of table.players) {
      if (player) this.out.state(player.user.id, this.viewFor(table, player.seat));
    }
    this.publishLobby();
  }

  private publishLobby() {
    for (const userId of this.lobbyWatchers.keys()) this.publishLobbyTo(userId);
  }

  private publishLobbyTo(userId: UserId) {
    if (!this.lobbyWatchers.has(userId)) return;
    const tables = this.summaries(userId);
    const json = JSON.stringify(tables);
    if (json === this.lastLobby.get(userId)) return;
    this.lastLobby.set(userId, json);
    this.out.lobby(userId, tables);
  }

  private mayJoin(table: Table, userId: UserId): boolean {
    if (!table.friendsOnly || !this.friends) return true;
    if (table.invited.has(userId)) return true;
    const host = this.seated(table)[0];
    return !host || this.friends.areFriends(userId, host.user.id);
  }

  private mayList(table: Table, userId: UserId): boolean {
    if (table.players.some((p) => p?.user.id === userId)) return true;
    if (!table.friendsOnly || !this.friends) return true;
    if (table.invited.has(userId)) return true;
    return table.players.some((p) => p && this.friends!.areFriends(userId, p.user.id));
  }

  private tell(player: Player | null, text: string, tone: Notice['tone']) {
    if (player) this.out.notice(player.user.id, { text, tone });
  }

  private tellOthers(table: Table, seat: Seat, text: string, tone: Notice['tone']) {
    for (const player of this.seated(table))
      if (player.seat !== seat) this.tell(player, text, tone);
  }

  private seated(table: Table): Player[] {
    return table.players.filter((player) => player !== null);
  }

  private inGame(table: Table, seat: Seat): boolean {
    const game = table.game;
    return this.isPlaying(table) && seat < game!.playerIds.length && !game!.out.has(seat);
  }

  private find(userId: UserId): { table: Table; player: Player } | null {
    const code = this.seatOf.get(userId);
    const table = code === undefined ? undefined : this.tables.get(code);
    const player = table?.players.find((p) => p?.user.id === userId);
    return table && player ? { table, player } : null;
  }

  private mustFind(userId: UserId): { table: Table; player: Player } {
    const found = this.find(userId);
    if (!found) throw new TableError(404, "You're not in a room.");
    return found;
  }

  private engineOf(game: Game): AnyEngine {
    const engine = this.engines(game.game);
    if (!engine) throw new Error(`No engine for ${game.game}`);
    return engine;
  }

  private ctx(): EngineContext {
    return { now: this.clock.now(), random: this.random };
  }

  private clockClear(handle: unknown) {
    if (handle !== null && handle !== undefined) this.clock.clearTimeout(handle);
  }
}

function parseProposal(raw: unknown): Proposal | null {
  if (!isRecord(raw)) return null;
  if (raw.kind === 'end' || raw.kind === 'restart') return { kind: raw.kind };
  if (raw.kind === 'play' && typeof raw.game === 'string' && Object.hasOwn(TABLE_GAMES, raw.game)) {
    return { kind: 'play', game: raw.game as TableGame };
  }
  return null;
}

function describe(proposal: Proposal, table: Table): string {
  if (proposal.kind === 'play') {
    const name = TABLE_GAMES[proposal.game].name;
    if (proposal.game === 'battleship' && proposal.options) {
      return `${name} (${describeBattleshipOptions(proposal.options)})`;
    }
    if (proposal.game === 'sos' && proposal.options) {
      return `${name} (${describeSosOptions(proposal.options)})`;
    }
    if (proposal.game === 'hangman' && proposal.options) {
      const who = (seat: Seat) => table.players[seat]?.user.username ?? `Player ${seat + 1}`;
      return `${name} (${describeHangmanOptions(proposal.options, who)})`;
    }
    return name;
  }
  return proposal.kind === 'end' ? 'ending the series' : 'a new series';
}
