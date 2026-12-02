# Game Lounge (COMP-3670, Group 22)

A website where you can chat with friends (one-on-one or in groups of up to 10) and play mini
games against each other.

Made with React and TypeScript (the website), Node.js with Express and Socket.IO (the server),
and SQLite (the database).

## Start it on your computer

You need Node.js 22.13 or newer (we use Node 24).

```bash
npm install
npm run dev
```

Then open http://localhost:5173. The home page should say the server is `ok` and Socket.IO is
`connected`.

The website runs on port 5173 and passes `/api` and `/socket.io` on to the server on port 3001,
so your browser only talks to one address. To change the server's port, copy `.env.example` to
`server/.env` and edit it.

## Play a game with someone

1. Make an account and log in.
2. **Add each other as friends:** click **Friends**, type their username and click **Send
   request**. They click **Accept** on their Friends page.
3. On the Friends page, click **Invite** next to your friend. A table opens for you, and they get
   a pop-up with a **Join** button. (Or: click **Play**, then **Host a table**, and give them the
   4-letter code.)
4. Pick a game. The other player has to accept before it starts.
5. Winning a game gives you points: Tic Tac Toe 1, Hangman 2, Connect 4 3, Battleship 3,
   Trivia Royale 5.
6. When you're done, click **End Series** (both players have to agree) to see the final
   scoreboard.

Tables are **for friends only**: other players can't see your table or sit down, even with the
code. To let anyone with the code join (a class demo, say), click **Anyone with the code** on your
table while you wait for the second player.

The Friends page also shows which friends are online and what they're playing, live.

Testing on your own? Open a private (incognito) window, log in with a second account, add each
other as friends, and join your own table.

## Play on your Wi-Fi (phones and other laptops)

1. On your laptop, run:

   ```bash
   npm run lan
   ```

2. It prints a link like `http://192.168.2.173:3001/play`.
3. On the phone or other laptop, connect to **the same Wi-Fi** and open that link.

The table page shows the same link, so you can copy it from there too.

If the link doesn't load:

- **Windows asked about Node.js?** Click **Allow**. If you clicked Cancel before, search the
  Start menu for "Allow an app through firewall" and tick Node.js.
- **Is your Wi-Fi set to "Public"?** Windows blocks other devices on Public networks. On your
  own home Wi-Fi, switch it to Private: Settings → Network & internet → Wi-Fi → your network
  → Network profile type → Private network.
- **School, work or café Wi-Fi** often stops devices from reaching each other. Try a home
  network or a phone hotspot.
- **Is the other person somewhere else?** It only works on the same network: your router hides
  your laptop from the internet (that's NAT). Use Delta instead (below).
- **"Port 3001 is already in use"?** Another copy of the server is running (`npm run dev` or
  `npm start`). Stop it first.

How does the network part work? See [docs/networking.md](docs/networking.md). It follows one
move from the phone to the server and back, matched to our lecture slides, and has a
Wireshark guide.

## Put it online on Delta (for everyone)

Delta (`delta.cs.uwindsor.ca`) is the CS department's server. The site only runs there while
someone has it launched. Everyone who joins sees the same accounts, chats and games.

### Start it (from your laptop)

1. Connect the UWindsor **GlobalProtect VPN** (portal `networklogin.uwindsor.ca`).
2. In the project folder, run `npm run delta`. It asks for your UWinID once, then your
   UWindsor password.
3. It gets the latest `main`, builds it, and prints the link:
   **http://delta.cs.uwindsor.ca:36722**
4. Keep the window open while people play. Press **Ctrl+C** (or close the window) to stop it.

### Join it (everyone else)

Connect the VPN (or be on campus Wi-Fi) and open **http://delta.cs.uwindsor.ca:36722**. You
don't need to run anything.

### First-time setup on Delta (only once)

Do this from the account that will host. The database is saved in that account
(`~/comp3670-data/app.db`), so **always launch from the same account**. Someone else's account
would start with an empty database.

1. With the VPN on, log in with `ssh <uwinid>@delta.cs.uwindsor.ca`. (If the prompt isn't
   `bash`, type `bash` and press Enter first.)
2. Paste this:

   ```bash
   mkdir -p ~/.ssh && ssh-keygen -t ed25519 -f ~/.ssh/comp3670_github -N "" -C delta-comp3670
   printf 'Host github.com\n  IdentityFile ~/.ssh/comp3670_github\n' >> ~/.ssh/config && chmod 600 ~/.ssh/config
   cat ~/.ssh/comp3670_github.pub
   ```

3. Copy the line it prints. On GitHub, open the repo's **Settings → Deploy keys → Add deploy
   key**, paste it, and leave "Allow write access" **off**.
4. Back on Delta, run this and answer `yes` to the fingerprint question:

   ```bash
   ssh -o ConnectTimeout=15 -T git@github.com
   ```

   "successfully authenticated" means it worked. (This uses the normal SSH port 22, because
   the campus network interferes with GitHub's port-443 SSH.)

5. Then:

   ```bash
   git clone git@github.com:HaydenLongerich/COMP3670-Project.git ~/COMP3670-Project
   exit
   ```

The first `npm run delta` after that installs Node 24 into `~/.local/node`, which takes a
minute.

If port 36722 is taken, use another one: `DELTA_PORT=36723 npm run delta`. Your UWinID is saved
in `.delta-user` (not committed). Delete that file to switch accounts.

## All the commands

Run these from the main project folder.

| Command             | What it does                                                           |
| ------------------- | ---------------------------------------------------------------------- |
| `npm run dev`       | Start the site on your computer, with live reload                      |
| `npm run lan`       | Start the site for phones and laptops on your Wi-Fi                    |
| `npm run delta`     | Start the site on Delta for everyone                                   |
| `npm run build`     | Build the site (into `client/dist` and `server/dist`)                  |
| `npm start`         | Run the built server (add `NODE_ENV=production` to serve the site too) |
| `npm test`          | Run the tests                                                          |
| `npm run typecheck` | Check the TypeScript types                                             |
| `npm run lint`      | Check the code with ESLint                                             |
| `npm run format`    | Tidy the code with Prettier                                            |

## What's in each folder

```
client/   The website (React). Talks to the server with normal requests (/api) and Socket.IO.
server/   The server (Node.js). Express for /api, Socket.IO for chat, online status and games.
shared/   TypeScript types both sides use, like the list of Socket.IO events.
docs/     How the networking works.
scripts/  The launchers for npm run delta and npm run lan.
```

To add a real-time feature, add its event to `shared/src/events.ts` first. Both sides then show
type errors until they handle it correctly.

## The database

SQLite, built into Node (`node:sqlite`), so there's nothing extra to install.

- It's one file, `server/data/app.db`. It's made the first time the server starts. Each person
  has their own copy (it's not in git).
- To start fresh, stop the server and delete the `server/data/` folder.
- To keep it somewhere else, set `DB_PATH` in `server/.env` (or `:memory:` for a throwaway one).
- To look inside, open it with [DB Browser for SQLite](https://sqlitebrowser.org/) or the SQLite
  extension for VS Code.
- The server prints `ExperimentalWarning: SQLite is an experimental feature` when it starts.
  That's normal.

For developers:

- `server/src/db/schema.ts` has all the tables: users and sessions, games and high scores,
  friends, chat rooms (DMs and groups of up to 10) and messages, game invites, matches with
  rounds and moves, and tournaments with brackets. It's normalized to 3NF, and calculated
  values (match points, leaderboards, win records, friend lists) are views.
- `server/src/db/*.ts` has the functions the server calls (`createUser`, `getSessionUser`,
  `saveMessage`, `getRecentMessages`, ...). They return the types in `shared/src/models.ts`.
  Database ids are numbers, sent to the browser as strings.
- To change the tables after people already have a database, raise `SCHEMA_VERSION` in
  `schema.ts` and add a migration step in `server/src/db/connection.ts`.

## Notes

- TypeScript stays at version 6.0 because `typescript-eslint` doesn't support TypeScript 7 yet.
