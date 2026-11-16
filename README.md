# COMP3670-Project: Mini Games and Chat (Group 22)

A website where users chat in DMs or groups (up to 10 people) and use those chat rooms as lobbies for multiplayer mini games.

**Stack:** React + TypeScript (Vite) · Node.js + Express + TypeScript · Socket.IO · SQL

## Layout

```
client/   React front end (Vite). Talks to the server over REST (/api) and Socket.IO.
server/   Node back end. Express for REST, Socket.IO for chat, presence and game moves.
shared/   TypeScript types used by BOTH sides: the Socket.IO event contract and data models.
```

`shared/src/events.ts` is the contract between front end and back end. To add a real-time feature, add the event there first. Both sides then get compile errors until they implement it correctly.

## Getting started

Requires Node 22+ (developed on Node 24).

```bash
npm install
npm run dev
```

Then open http://localhost:5173. The home page should show the REST health check as `ok` and Socket.IO as `connected`, with a live round-trip time.

- Vite (client) runs on **5173** and forwards `/api` and `/socket.io` to the server, so the browser only talks to one origin.
- The Node server runs on **3001**. To change it, copy `.env.example` to `server/.env`.

## Scripts (run from the repo root)

| Command             | What it does                                                             |
| ------------------- | ------------------------------------------------------------------------ |
| `npm run dev`       | Run server and client together with hot reload                           |
| `npm run build`     | Build client to `client/dist` and server to `server/dist`                |
| `npm start`         | Run the built server (set `NODE_ENV=production` to serve the client too) |
| `npm run typecheck` | Type-check all three packages                                            |
| `npm run lint`      | ESLint                                                                   |
| `npm run format`    | Prettier                                                                 |

## Production

```bash
npm run build
NODE_ENV=production npm start
```

In production the Node server serves the built React app itself, so the site, REST API and WebSocket all share one port.

## Where things go next

- **REST routes:** `server/src/index.ts` (look for the `TODO: mount REST routers`)
- **Socket handlers:** `server/src/socket.ts`, one `registerXHandlers(io, socket)` file per feature
- **Socket auth:** the `io.use(...)` TODO in `server/src/socket.ts`
- **Pages:** `client/src/` (replace the placeholder `App.tsx` with a router)

## Notes

- TypeScript is pinned to 6.0 because `typescript-eslint` doesn't support TypeScript 7 yet.
