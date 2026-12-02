# How the games use the network

This page explains what happens on the network when two people play at a Game Lounge table,
and which lecture slide each idea comes from. Slides are named by deck and number, for
example "Lect4 slide 43" is slide 43 of the Lect4 deck (Chapter 3, Transport Layer).

Everything below was checked in a real Wireshark capture of `npm run lan`, not just taken from
the docs of the tools we use. The numbers in the examples come from that capture.

## 1. The life of one move

This follows "a day in the life of a web request" (Lect7 slides 40-47), but for one Tic Tac Toe
move from a phone on the same Wi-Fi as the laptop running `npm run lan`.

### Before the game

1. **The phone joins the Wi-Fi.** It finds the access point and connects to it
   (WMNet slides 18-21).
2. **It gets an IP address.** The Wi-Fi router gives it one with DHCP, for example
   `192.168.2.40`, plus the subnet mask `255.255.255.0` and the router's address
   (Lect5 slides 28-31). The laptop got `192.168.2.173` the same way. Both are in the same
   subnet, `192.168.2.0/24` (Lect5 slides 22-23 and 26).
3. **No DNS needed.** The link `npm run lan` prints is an IP address, so the phone doesn't
   need to look up a name. (On Delta, the browser first asks DNS for the address of
   `delta.cs.uwindsor.ca`, Lect2 slides 36-37.)
4. **ARP finds the laptop.** The laptop is on the same subnet, so the phone can send to it
   directly. It needs the laptop's MAC address for that, so it asks with ARP
   (Lect7 slides 11-15). For an address on another subnet it would send to the router
   instead (Lect7 slide 18).
5. **The access point passes the frames along**, like a switch does on wired Ethernet
   (WMNet slide 19, Lect7 slides 29-35).
6. **TCP connects** to port 3001 with the 3-way handshake (Lect4 slide 43). From the capture:

   | Frame | From → to        | Flags   | seq        | ack        |
   | ----- | ---------------- | ------- | ---------- | ---------- |
   | 79    | browser → server | SYN     | 3291700261 |            |
   | 80    | server → browser | SYN-ACK | 2070378976 | 3291700262 |
   | 81    | browser → server | ACK     | 3291700262 | 2070378977 |

   Each side picks a random starting number and the other side answers with that number + 1.

7. **The 4-tuple names the connection.** TCP tells connections apart by
   (client IP, client port, server IP, server port) (Lect4 slides 17-18). Here it was
   `192.168.2.173:60872 → 192.168.2.173:3001`. The "Your connection" panel on the table page
   shows your own 4-tuple, and each player has a different one.
8. **HTTP loads the page and logs you in** (Lect2 slides 16-23). The login reply sets a
   `sessionID` cookie (`HttpOnly; SameSite=Lax`), and the browser sends it back with every
   request after that, including the game connection (Lect2 slides 25-27).
9. **The connection becomes a WebSocket.** Socket.IO starts with a few normal HTTP requests
   (`/socket.io/?EIO=4&transport=polling`). Then it sends one more GET with the headers
   `Connection: Upgrade` and `Upgrade: websocket`. The server answers
   **`101 Switching Protocols`** (frame 90 in the capture). After that, the same TCP
   connection stays open and carries game messages both ways. It's like a persistent HTTP
   connection (Lect2 slide 18), except that either side can send at any time.

### The move

10. **You click a square.** The browser sends this text message (frame 627):

    ```
    4236["table:move",{"gameId":1,"game":"tictactoe","move":{"square":4}}]
    ```

    `42` marks a Socket.IO event, and `36` is the request number, so the reply can be matched
    to it. The message is wrapped in layers: a WebSocket frame, inside a TCP segment, inside
    an IP datagram, inside a Wi-Fi frame (encapsulation, Lect-1 slide 40; Wireshark0 slide 5).

11. **TCP confirms it arrived.** The move was 76 bytes starting at seq 1773. The server's TCP
    answers with ACK 1849 (1773 + 76), meaning "I have everything up to byte 1849, send that
    next" (Lect4 slides 29-30).
12. **The server checks the move.** The server is the referee: browsers never talk to each
    other directly (client-server, Lect2 slide 4). A move out of turn gets `403`, a move that
    makes no sense gets `400`, and a move meant for a game that already ended gets `409`.
    These are HTTP status codes (Lect2 slide 23 shows 200, 301, 400, 404 and 505 as samples;
    403, 409 and 500 are standard HTTP codes too).
13. **Both players get the new state.** The server numbers every update (`"seq":5` here) and
    sends each player only their own view: frame 629 to the phone, frame 631 to the other
    player over their own connection. A browser ignores any update with a lower `seq` than
    one it already has, the way TCP uses sequence numbers to keep data in order
    (Lect4 slides 29-30).
14. **The reply comes back:** `4336[{"ok":true,"status":200}]` (frame 633), the answer to
    request 36.
15. **Round-trip time.** Every 2 seconds the browser sends `system:ping` and times the
    answer. That time is a SampleRTT, and the browser keeps EstimatedRTT, DevRTT and
    TimeoutInterval exactly like TCP does: EstimatedRTT = 0.875·EstimatedRTT + 0.125·SampleRTT,
    DevRTT = 0.75·DevRTT + 0.25·|SampleRTT − EstimatedRTT|, and
    TimeoutInterval = EstimatedRTT + 4·DevRTT (Lect4 slides 32-34). If a request gets no
    reply within TimeoutInterval (at least 1 second), the page says it's still waiting.

## 2. Why TCP and not UDP

Interactive games need low delay (Lect2 slides 9-10), and games can use either UDP or TCP
(Lect2 slide 12). Our games are turn based: every move has to arrive, exactly once, and in
the right order. That is what TCP gives (Lect2 slide 11, Lect4 slide 7), so we use TCP. On a
home Wi-Fi the round trip is only a few milliseconds, so TCP's extra work isn't noticeable.

TCP does not promise anything about timing (Lect2 slide 11). So Trivia Royale's 15-second
timer runs on the server: each question has a deadline, like the timeout a TCP sender sets
(Lect4 slides 31-32), and an answer that arrives after it is refused with `409`. The countdown
in the browser starts from the time left minus half the EstimatedRTT, because the update took
about that long to arrive (Lect-1 slides 26-30, Lect4 slide 33).

## 3. Every lecture idea and where it is in the code

| Idea                                          | Slides                              | Where                                                                |
| --------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| Client-server: the server is the referee      | Lect2 slide 4                       | `server/src/tables/manager.ts`                                       |
| A process is found by IP address + port       | Lect2 slide 8                       | `scripts/lan.mjs`                                                    |
| TCP, not UDP                                  | Lect2 slides 9-12                   | "Your connection" panel, `client/src/play/ConnectionPanel.tsx`       |
| HTTP status codes in every reply              | Lect2 slide 23                      | `shared/src/tables.ts`, `server/src/tables/engine.ts`                |
| Login cookie on the game connection           | Lect2 slides 25-27                  | `server/src/socket.ts` (Hayden's)                                    |
| A TCP server: one port, one socket per player | Lect3 slides 35-38                  | `server/src/tables/handlers.ts`                                      |
| TCP demux by the 4-tuple                      | Lect4 slides 17-18                  | `server/src/tables/network.ts`, "Your connection" panel              |
| Sequence numbers keep updates in order        | Lect4 slides 29-30                  | `seq` in `shared/src/tables.ts`, `client/src/play/useTable.ts`       |
| EstimatedRTT, DevRTT, TimeoutInterval         | Lect4 slides 32-34                  | `client/src/play/rtt.ts`, `client/src/play/api.ts`                   |
| A deadline like a TCP timeout                 | Lect4 slides 31-32                  | `server/src/tables/games/trivia.ts`                                  |
| Delay on the way (processing, queueing, ...)  | Lect-1 slides 26-30                 | `client/src/play/games/TriviaBoard.tsx` (countdown)                  |
| IP addresses, subnets, DHCP                   | Lect5 slides 22-23, 26-31           | `scripts/lan.mjs`, LAN link on the invite card                       |
| NAT: why outsiders can't join                 | Lect5 slide 33                      | README "Play on your Wi-Fi", "Your connection" panel                 |
| Packets can be sniffed; attackers eavesdrop   | Lect-1 slide 45, security-I slide 6 | Hidden information stays on the server (Hangman, Battleship, Trivia) |
| TLS would encrypt it                          | Lect2 slide 13                      | Section 4 below                                                      |
| The server decides who may join (403)         | security-I slide 6, Lect2 slide 23  | Friends-only tables, `server/src/tables/manager.ts`                  |
| Each player only gets the tables they may see | security-I slide 6                  | Private lobby lists, `summaries()` in `server/src/tables/manager.ts` |
| The server pushes without being asked         | Lect2 slides 16-22                  | Friend updates and invites, `server/src/friends/`                    |

## 4. See it yourself in Wireshark

A packet sniffer is a capture library plus an analyzer (Wireshark0 slide 2). On Windows the
capture library is Npcap, which installs with Wireshark.

1. Start the game in LAN mode: `npm run lan`.
2. Open Wireshark and **pick the interface** (Wireshark0 slide 3):
   - Phone or second laptop on the Wi-Fi: pick **Wi-Fi** on the laptop running the server.
   - Both browsers on the same laptop: pick **Adapter for loopback traffic capture**. Traffic
     from a browser to the laptop's own address never leaves the laptop, even when you use
     its Wi-Fi address (`192.168.2.173`), so it only shows up here.
3. Start the capture with no capture filter, then type this in the display filter bar:
   `tcp.port == 3001`. (A capture filter on the loopback adapter caught nothing when we
   tried it.)
4. Play a few moves, then stop the capture.
5. Find these, one display filter at a time:

   | What                            | Display filter                                  |
   | ------------------------------- | ----------------------------------------------- |
   | The 3-way handshake             | `tcp.port == 3001 && tcp.flags.syn == 1`        |
   | The switch to WebSocket (101)   | `http.response.code == 101`                     |
   | Your moves                      | `websocket.payload.text contains "table:move"`  |
   | The state the server sends back | `websocket.payload.text contains "table:state"` |

6. Click a packet and look at its layers: the link layer (Wi-Fi/Ethernet, or "Null/Loopback"
   on the loopback adapter), then IP, then TCP, then the message (Wireshark0 slide 5).
   **Statistics → Conversations → TCP** lists every 4-tuple.
7. Notice that you can read every message. `ws://` is plain text, so anyone on the same
   Wi-Fi with a sniffer could read it too (Lect-1 slide 45, security-I slide 6). That's why
   the server never sends hidden things early: Battleship ships stay hidden until they sink,
   the Hangman word stays hidden until the end, and Trivia answers stay hidden until the
   reveal. Over the internet you would use `https://` and `wss://`, where TLS encrypts the
   messages (Lect2 slide 13).

Frames sent by the browser are "masked" (a WebSocket rule). Wireshark unmasks them for you.

### Screenshots for the report

1. The handshake: SYN, SYN-ACK, ACK with their seq and ack numbers.
2. The `101 Switching Protocols` response with its `Upgrade: websocket` header.
3. A `table:move` message, with the layers opened up.
4. The TCP ACK right after it (ack = seq + length).
5. The two `table:state` messages, one per player, with different 4-tuples.
6. Statistics → Conversations → TCP.
7. The "Your connection" panel next to the same 4-tuple in Wireshark.
8. A Trivia `table:state` sent during a question, showing `"reveal":null`.
