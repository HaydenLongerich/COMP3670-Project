// SQLite schema for the whole app. Applied automatically on server start (see ./index.ts).
//
// Normalized to 3NF: values that can be calculated (match points, leaderboards,
// two-way friend lists, a tournament match's rules) are views, not stored columns.
//
// IDs are INTEGER primary keys in the database; the API sends them as strings
// (String(id)) to match the UserId / RoomId types in @group22/shared.
// Times are ISO-8601 text in UTC, the same format as ChatMessage.sentAt.
//
// Changing the schema: bump SCHEMA_VERSION, change `schema` below (used for new databases)
// and add a migration step in ./connection.ts (used for databases made by older code).
//
// Version history:
//   1  first version
//   2  all five table games in `games`; a finished match can be a draw (decided_by = 'draw',
//      no winner); v_win_record counts draws

//   3  group chat admins and non-reusable room IDs
//   4  chat_reads: the last message each member has read, for unread dots

export const SCHEMA_VERSION = 4;

const NOW = `(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

// The parts below are shared by `schema` (new databases) and the version 2 migration in
// ./connection.ts, so both end up with exactly the same tables and views.

/** Every game. Slugs match GameType in shared/src/models.ts. */
export const GAMES_SEED = /* sql */ `
INSERT OR IGNORE INTO games (slug, name) VALUES
    ('connect4', 'Connect 4'), ('chess', 'Chess'), ('tictactoe', 'Tic Tac Toe'),
    ('hangman', 'Hangman'), ('battleship', 'Battleship'), ('trivia', 'Trivia Royale'),
    ('sos', 'SOS');
`;

/** The matches table, under the given name (the migration builds it as a copy first). */
export const matchesTable = (name: string) => /* sql */ `
CREATE TABLE ${name} (
    match_id       INTEGER PRIMARY KEY,
    slot_id        INTEGER REFERENCES bracket_slots(slot_id),    -- null = casual match
    room_id        INTEGER REFERENCES chat_rooms(room_id) ON DELETE SET NULL, -- lobby it was played from
    game_id        INTEGER REFERENCES games(game_id),            -- casual only
    points_to_win  INTEGER CHECK (points_to_win > 0),            -- casual only
    max_rounds     INTEGER CHECK (max_rounds >= points_to_win),  -- casual only
    is_ranked      INTEGER NOT NULL DEFAULT 0 CHECK (is_ranked IN (0, 1)),
    status         TEXT NOT NULL DEFAULT 'waiting'
                   CHECK (status IN ('waiting', 'in_progress', 'finished', 'abandoned', 'voided')),
    winner_id      INTEGER,
    decided_by     TEXT CHECK (decided_by IN ('normal', 'tiebreaker', 'forfeit', 'draw')),
    started_at     TEXT,
    ended_at       TEXT,
    -- the winner must be one of this match's players
    FOREIGN KEY (match_id, winner_id) REFERENCES match_players (match_id, user_id)
        DEFERRABLE INITIALLY DEFERRED,
    -- 3NF: tournament matches take their game and rules from the tournament
    CHECK (slot_id IS NULL OR (game_id IS NULL AND points_to_win IS NULL AND max_rounds IS NULL)),
    CHECK (slot_id IS NOT NULL OR (game_id IS NOT NULL AND points_to_win IS NOT NULL)),
    -- a finished match is a draw (no winner) or was won by someone
    CHECK (status <> 'finished'
           OR (decided_by IS 'draw' AND winner_id IS NULL)
           OR (decided_by IS NOT NULL AND decided_by IS NOT 'draw' AND winner_id IS NOT NULL))
);
`;

/** Index on the matches table (made after it, since the migration renames the table). */
export const MATCHES_INDEX = /* sql */ `
-- a bracket slot can have many matches (replays) but only one that isn't voided
CREATE UNIQUE INDEX uq_one_live_match_per_slot
    ON matches (slot_id) WHERE slot_id IS NOT NULL AND status <> 'voided';
`;

/** The views that read the matches table (the migration drops and remakes them). */
export const MATCH_VIEWS = /* sql */ `
CREATE VIEW v_match_points AS
SELECT mp.match_id,
       mp.user_id,
       COUNT(r.round_id) FILTER (WHERE r.is_tiebreaker = 0) AS points,
       COUNT(r.round_id) FILTER (WHERE r.is_tiebreaker = 1) AS tiebreakers_won
FROM match_players mp
LEFT JOIN match_rounds r ON r.match_id = mp.match_id AND r.winner_id = mp.user_id
GROUP BY mp.match_id, mp.user_id;

CREATE VIEW v_match_rules AS
SELECT m.match_id,
       COALESCE(m.game_id, t.game_id)             AS game_id,
       COALESCE(m.points_to_win, t.points_to_win) AS points_to_win,
       COALESCE(m.max_rounds, t.max_rounds)       AS max_rounds,
       t.tournament_id,
       bs.round    AS bracket_round,
       bs.position AS bracket_position
FROM matches m
LEFT JOIN bracket_slots bs ON bs.slot_id = m.slot_id
LEFT JOIN tournaments  t  ON t.tournament_id = bs.tournament_id;

-- Wins, losses and draws per player per game, from finished matches
CREATE VIEW v_win_record AS
SELECT mp.user_id, r.game_id,
       -- IS / IS NOT, not = / <>: a draw has no winner, and NULL = x would be NULL, not 0
       SUM(m.winner_id IS mp.user_id)                                AS wins,
       SUM(m.winner_id IS NOT NULL AND m.winner_id IS NOT mp.user_id) AS losses,
       SUM(m.winner_id IS NULL)                                      AS draws
FROM matches m
JOIN v_match_rules r  ON r.match_id = m.match_id
JOIN match_players mp ON mp.match_id = m.match_id
WHERE m.status = 'finished'
GROUP BY mp.user_id, r.game_id;
`;

export const chatRoomsTable = (name: string) => /* sql */ `
CREATE TABLE ${name} (
    room_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    name           TEXT,                                -- null for DMs
    type           TEXT NOT NULL CHECK (type IN ('dm', 'group')),
    created_by     INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    created_at     TEXT NOT NULL DEFAULT ${NOW},
    CHECK (type = 'dm' OR name IS NOT NULL)
);
`;

export const roomMembersTable = (name: string) => /* sql */ `
CREATE TABLE ${name} (
    room_id        INTEGER NOT NULL REFERENCES chat_rooms(room_id) ON DELETE CASCADE,
    user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    role           TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
    joined_at      TEXT NOT NULL DEFAULT ${NOW},
    PRIMARY KEY (room_id, user_id)
) WITHOUT ROWID;
`;

export const ROOM_MEMBER_RULES = /* sql */ `
CREATE INDEX idx_room_members_user ON room_members (user_id);

-- Groups hold at most 10 people, DMs exactly 2
CREATE TRIGGER trg_room_size_limit
BEFORE INSERT ON room_members
WHEN (SELECT COUNT(*) FROM room_members WHERE room_id = NEW.room_id) >=
     (SELECT CASE type WHEN 'dm' THEN 2 ELSE 10 END FROM chat_rooms WHERE room_id = NEW.room_id)
BEGIN
    SELECT RAISE(ABORT, 'room is full');
END;
`;

/** The newest message each member has read in each chat (unread = newer ones from others). */
export const CHAT_READS = /* sql */ `
CREATE TABLE chat_reads (
    room_id        INTEGER NOT NULL,
    user_id        INTEGER NOT NULL,
    last_read_id   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (room_id, user_id),
    FOREIGN KEY (room_id, user_id) REFERENCES room_members(room_id, user_id) ON DELETE CASCADE
) WITHOUT ROWID;
`;

export const schema = /* sql */ `
-- -------------------------------------------------------------------
-- Users and login sessions
-- -------------------------------------------------------------------
CREATE TABLE users (
    user_id        INTEGER PRIMARY KEY,
    username       TEXT NOT NULL UNIQUE COLLATE NOCASE
                   CHECK (length(username) BETWEEN 1 AND 30),
    email          TEXT UNIQUE COLLATE NOCASE,          -- optional: register only asks for a username
    password_hash  TEXT NOT NULL,                       -- argon2 hash, never the password
    display_name   TEXT,
    avatar_url     TEXT,
    created_at     TEXT NOT NULL DEFAULT ${NOW},
    last_login     TEXT
);

CREATE TABLE sessions (
    session_id     TEXT PRIMARY KEY,                    -- random UUID stored in the sessionID cookie
    user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    expires_at     INTEGER NOT NULL,                    -- milliseconds since epoch, like Date.now()
    created_at     TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX idx_sessions_user ON sessions (user_id);

-- -------------------------------------------------------------------
-- Games (slug matches GameType in shared/src/models.ts)
-- -------------------------------------------------------------------
CREATE TABLE games (
    game_id        INTEGER PRIMARY KEY,
    slug           TEXT NOT NULL UNIQUE,                -- 'connect4', 'chess', ...
    name           TEXT NOT NULL,
    score_type     TEXT NOT NULL DEFAULT 'higher' CHECK (score_type IN ('higher', 'lower')),
    tiebreak_rule  TEXT NOT NULL DEFAULT 'sudden_death'
                   CHECK (tiebreak_rule IN ('sudden_death', 'mini_game'))
);
${GAMES_SEED}

-- High scores, for score-based mini games (one row per run)
CREATE TABLE scores (
    score_id       INTEGER PRIMARY KEY,
    user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    game_id        INTEGER NOT NULL REFERENCES games(game_id),
    score_value    INTEGER NOT NULL CHECK (score_value >= 0),
    achieved_at    TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX idx_scores_leaderboard ON scores (game_id, score_value DESC);
CREATE INDEX idx_scores_user        ON scores (user_id, game_id);

-- -------------------------------------------------------------------
-- Friends (each pair stored once, smaller id first)
-- -------------------------------------------------------------------
CREATE TABLE friendships (
    user_id_1      INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    user_id_2      INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'accepted', 'blocked')),
    requested_by   INTEGER NOT NULL,
    created_at     TEXT NOT NULL DEFAULT ${NOW},
    PRIMARY KEY (user_id_1, user_id_2),
    CHECK (user_id_1 < user_id_2),
    CHECK (requested_by IN (user_id_1, user_id_2))
) WITHOUT ROWID;
CREATE INDEX idx_friendships_user2 ON friendships (user_id_2);

-- -------------------------------------------------------------------
-- Chat rooms: DMs or groups of up to 10, also used as game lobbies
-- -------------------------------------------------------------------
${chatRoomsTable('chat_rooms')}
${roomMembersTable('room_members')}
${ROOM_MEMBER_RULES}

-- -------------------------------------------------------------------
-- Tournaments and brackets
-- -------------------------------------------------------------------
CREATE TABLE tournaments (
    tournament_id  INTEGER PRIMARY KEY,
    game_id        INTEGER NOT NULL REFERENCES games(game_id),
    name           TEXT NOT NULL,
    format         TEXT NOT NULL CHECK (format IN ('single_elim', 'double_elim', 'round_robin')),
    points_to_win  INTEGER NOT NULL CHECK (points_to_win > 0),
    max_rounds     INTEGER CHECK (max_rounds >= points_to_win),
    max_players    INTEGER NOT NULL CHECK (max_players >= 2),
    tiebreak_rule  TEXT NOT NULL DEFAULT 'head_to_head'
                   CHECK (tiebreak_rule IN ('head_to_head', 'round_diff', 'playoff')),
    status         TEXT NOT NULL DEFAULT 'registration'
                   CHECK (status IN ('registration', 'in_progress', 'finished', 'cancelled')),
    start_date     TEXT
);

CREATE TABLE tournament_participants (
    tournament_id  INTEGER NOT NULL REFERENCES tournaments(tournament_id) ON DELETE CASCADE,
    user_id        INTEGER NOT NULL REFERENCES users(user_id),
    seed           INTEGER CHECK (seed > 0),
    PRIMARY KEY (tournament_id, user_id),
    UNIQUE (tournament_id, seed)
) WITHOUT ROWID;

CREATE TABLE bracket_slots (
    slot_id        INTEGER PRIMARY KEY,
    tournament_id  INTEGER NOT NULL REFERENCES tournaments(tournament_id) ON DELETE CASCADE,
    round          INTEGER NOT NULL CHECK (round > 0),
    position       INTEGER NOT NULL CHECK (position > 0),
    next_slot_id   INTEGER,                             -- null for the final
    winner_id      INTEGER,                             -- cached winner of the slot's counting match
    UNIQUE (tournament_id, round, position),
    UNIQUE (tournament_id, slot_id),
    FOREIGN KEY (tournament_id, next_slot_id) REFERENCES bracket_slots (tournament_id, slot_id),
    FOREIGN KEY (tournament_id, winner_id)
        REFERENCES tournament_participants (tournament_id, user_id),
    CHECK (next_slot_id IS NULL OR next_slot_id <> slot_id)
);

-- -------------------------------------------------------------------
-- Matches (casual from an invite, or a bracket slot), players, rounds, moves
-- -------------------------------------------------------------------
${matchesTable('matches')}
${MATCHES_INDEX}
CREATE TABLE match_players (
    match_id       INTEGER NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
    user_id        INTEGER NOT NULL REFERENCES users(user_id),
    PRIMARY KEY (match_id, user_id)
) WITHOUT ROWID;
CREATE INDEX idx_match_players_user ON match_players (user_id);

-- One row per game inside a match (first to points_to_win)
CREATE TABLE match_rounds (
    round_id       INTEGER PRIMARY KEY,
    match_id       INTEGER NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
    round_number   INTEGER NOT NULL CHECK (round_number > 0),
    winner_id      INTEGER,                             -- null = draw
    is_tiebreaker  INTEGER NOT NULL DEFAULT 0 CHECK (is_tiebreaker IN (0, 1)),
    played_at      TEXT NOT NULL DEFAULT ${NOW},
    UNIQUE (match_id, round_number),
    FOREIGN KEY (match_id, winner_id) REFERENCES match_players (match_id, user_id)
);

-- Every 'game:move', so a game can be resumed after a reconnect or replayed
CREATE TABLE match_moves (
    match_id       INTEGER NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
    move_number    INTEGER NOT NULL CHECK (move_number > 0),
    round_number   INTEGER NOT NULL DEFAULT 1 CHECK (round_number > 0),
    user_id        INTEGER NOT NULL,
    move           TEXT NOT NULL CHECK (json_valid(move)),   -- the move payload as JSON
    played_at      TEXT NOT NULL DEFAULT ${NOW},
    PRIMARY KEY (match_id, move_number),
    FOREIGN KEY (match_id, user_id) REFERENCES match_players (match_id, user_id)
) WITHOUT ROWID;

-- 'game:invite' / 'game:accept' (invite_id is the GameInvite.inviteId string)
CREATE TABLE game_invites (
    invite_id      TEXT PRIMARY KEY,
    room_id        INTEGER NOT NULL REFERENCES chat_rooms(room_id) ON DELETE CASCADE,
    game_id        INTEGER NOT NULL REFERENCES games(game_id),
    from_user_id   INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
    match_id       INTEGER REFERENCES matches(match_id),  -- set when accepted
    created_at     TEXT NOT NULL DEFAULT ${NOW},
    CHECK (status <> 'accepted' OR match_id IS NOT NULL)
);
CREATE INDEX idx_game_invites_room ON game_invites (room_id, status);

-- -------------------------------------------------------------------
-- Messages (body / sent_at match ChatMessage in shared/src/models.ts)
-- -------------------------------------------------------------------
CREATE TABLE messages (
    message_id     INTEGER PRIMARY KEY,
    room_id        INTEGER NOT NULL REFERENCES chat_rooms(room_id) ON DELETE CASCADE,
    sender_id      INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    message_type   TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'system')),
    match_id       INTEGER REFERENCES matches(match_id) ON DELETE SET NULL,
    body           TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
    sent_at        TEXT NOT NULL DEFAULT ${NOW},
    edited_at      TEXT,
    is_deleted     INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    CHECK (message_type = 'text' OR sender_id IS NULL)
);
CREATE INDEX idx_messages_room_time ON messages (room_id, sent_at DESC);
${CHAT_READS}

-- -------------------------------------------------------------------
-- Views: derived data, calculated instead of stored
-- -------------------------------------------------------------------
${MATCH_VIEWS}
CREATE VIEW v_leaderboard AS
WITH best AS (
    SELECT s.game_id, s.user_id,
           CASE WHEN g.score_type = 'higher' THEN MAX(s.score_value)
                ELSE MIN(s.score_value) END AS best_score
    FROM scores s JOIN games g ON g.game_id = s.game_id
    GROUP BY s.game_id, s.user_id
)
SELECT b.game_id, g.slug AS game, u.user_id, u.username, b.best_score,
       RANK() OVER (PARTITION BY b.game_id
                    ORDER BY CASE WHEN g.score_type = 'higher' THEN -b.best_score
                                  ELSE b.best_score END) AS rank
FROM best b
JOIN games g ON g.game_id = b.game_id
JOIN users u ON u.user_id = b.user_id;

CREATE VIEW v_friends AS
SELECT user_id_1 AS user_id, user_id_2 AS friend_id, created_at
FROM friendships WHERE status = 'accepted'
UNION ALL
SELECT user_id_2, user_id_1, created_at
FROM friendships WHERE status = 'accepted';
`;
