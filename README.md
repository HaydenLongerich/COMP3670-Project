# Handshake

COMP-3670 · Group 22

Handshake is a browser app for direct and group chat, live game rooms, and match history.
Play Tic Tac Toe, Hangman, SOS, Connect 4, Battleship, or Trivia Royale (up to four players).

Built with React, TypeScript, Node.js, Express, Socket.IO, and SQLite.

## Run locally

Use Node.js 24. From the repo root, run the following.

```sh
npm install
npm run dev
```

Open [localhost:5173](http://localhost:5173). Create an account and invite a friend from the Friends
page, or host a room and share its code. Rooms are friends-only by default.

## Play on your Wi-Fi

Run npm run lan and open the printed link on another device on the same network.

## Test and deploy

- npm test runs the tests. npm run typecheck checks TypeScript.
- The [group VM](https://grp22.cs.uwindsor.ca) requires campus network access or the UWindsor VPN.
