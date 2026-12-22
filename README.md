# UOB Strangers

Anonymous random chat for **University of Brahmanbaria** students.
No sign-up, no login, no profiles, no stored messages — one page, one job: pair a student with a random
stranger from the same university and let them talk.

![Welcome screen](docs/screen-welcome.png)

---

## 1. What it does

| Step | Behaviour |
| --- | --- |
| 1 | A welcome screen asks for the university name. |
| 2 | Only `UOB` / `University of Brahmanbaria` (and a few spellings, see `server/constants.js`) passes. Anything else is refused. |
| 3 | After that the student gets a temporary anonymous identity: **Stranger 101**, **Stranger 764**, … |
| 4 | **Find a Stranger** puts them in a queue; the server pairs two waiting students into a private room. |
| 5 | They chat in real time (bubbles, timestamps, typing indicator). |
| 6 | Either side can **Find Another** (skip), **End Chat**, **Report** or **Block**. The room closes for both, and the other student is told what happened. |

The university check is a **self-declaration gate, not proof of enrolment**. It keeps the room
feeling right for UOB students; it cannot verify anyone. That trade-off is intentional — there is no
registration, so there is nothing to verify against.

---

## 2. Features

- No registration, no login, no accounts, no profile creation.
- Anonymous random 1-to-1 matching, in memory only.
- Real-time messaging over Socket.IO (instant delivery, no polling).
- Message bubbles with timestamps, typing indicator, connection status.
- Find a Stranger · Find Another (skip) · End Chat · Report · Block.
- Online / waiting / chatting counters in the header.
- Automatic disconnect: if one student closes the tab, the other is notified immediately.
- Mobile-first responsive layout; pure white background, grey typography, one blue accent.

---

## 3. Tech stack

**Frontend** React 18 · Vite 5 · Tailwind CSS 3 · socket.io-client · lucide-react
**Backend** Node.js · Express 4 · Socket.IO 4
**Database** none. Matching, rooms and messages live in memory and disappear on restart
(see [§9](#9-why-no-mongodb-yet) if you ever want to add one).

---

## 4. Project structure

```
uob-strangers/
├─ package.json                # root scripts (runs both apps with one command)
├─ docs/                       # screenshots used in this README
│
├─ server/                     # Node + Express + Socket.IO
│  ├─ index.js                 # HTTP + all socket event handlers
│  ├─ store.js                 # in-memory users, queue, rooms, blocks, reports
│  ├─ constants.js             # university aliases + spam/privacy limits
│  └─ smoke-test.mjs           # 31 automated checks against the socket API
│
└─ client/                     # React + Vite + Tailwind (one single page)
   ├─ index.html
   ├─ vite.config.js           # dev proxy: /socket.io and /api -> :3001
   ├─ tailwind.config.js
   └─ src/
      ├─ App.jsx               # the one page: welcome -> lobby -> searching -> chat -> ended
      ├─ main.jsx
      ├─ index.css             # Tailwind + the small design system (.btn-accent, .field …)
      ├─ lib/socket.js         # single shared Socket.IO connection
      ├─ hooks/useStrangerChat.js  # all chat state and socket listeners
      └─ components/
         ├─ WelcomeScreen.jsx  # university gate
         ├─ LobbyScreen.jsx    # "Find a Stranger"
         ├─ SearchingScreen.jsx
         ├─ ChatScreen.jsx     # header, messages, composer, modals
         ├─ EndedScreen.jsx
         ├─ MessageBubble.jsx
         ├─ TypingDots.jsx
         ├─ ReportDialog.jsx
         └─ Dialog.jsx         # reusable white modal
```

---

## 5. Running it in VS Code (Windows PowerShell)

### 5.1 Prerequisites

- **Node.js 18 or newer** — check with `node -v` (get it from <https://nodejs.org>).
- **VS Code** with the built-in Terminal: `Ctrl + ~`.

> If PowerShell refuses to run `npm` with *"npm.ps1 cannot be loaded because running scripts is
> disabled on this system"*, run this once and reopen the terminal:
>
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
> ```

### 5.2 Install (once)

```powershell
cd C:\Users\YourName\Projects\uob-strangers

npm install                 # root: the concurrently helper
npm install --prefix server # express, socket.io
npm install --prefix client # react, vite, tailwind, socket.io-client, lucide-react
```

### 5.3 Run — option A: one command (recommended)

```powershell
npm run dev
```

This starts **both** servers at once (blue = backend, magenta = frontend) via `concurrently`.
Then open <http://localhost:5173>.

### 5.4 Run — option B: two terminals

Terminal 1 — backend (http://localhost:3001):

```powershell
cd server
npm run dev          # node --watch index.js
```

Terminal 2 — frontend (http://localhost:5173):

```powershell
cd client
npm run dev
```

Vite proxies `/socket.io` and `/api` to `127.0.0.1:3001`, so the browser only ever talks to
`localhost:5173` — no CORS headaches, no second URL to remember.

### 5.5 Test the anonymity yourself

Open <http://localhost:5173> in a **normal window** and again in an **Incognito window** (or a
different browser) — two separate sessions, so you can chat with yourself. Enter `UOB` in both,
click **Find a Stranger** in both, and you will be paired.

### 5.6 Useful commands

| Command (from the project root) | What it does |
| --- | --- |
| `npm run dev` | backend + frontend together |
| `npm run dev:server` | backend only |
| `npm run dev:client` | frontend only |
| `npm run build` | production build into `client/dist` |
| `npm start` | production: Express serves `client/dist` **and** the socket API on one port (`3001`) |
| `npm --prefix server run test:smoke` | 31 automated socket/API checks (server must be running) |

---

## 6. Production build

```powershell
npm run build     # -> client/dist
npm start         # http://localhost:3001  (app + socket API on one port)
```

Express automatically serves `client/dist` if that folder exists, with a catch-all route so the
single page keeps working on refresh. On a host (Render, Railway, Fly.io, a VPS…) you only need one
Node process, `npm install --prefix server`, `npm run build`, `npm start`.

Environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | Port the Node server listens on. |
| `CLIENT_ORIGIN` | `*` | Allowed CORS origin for the Socket.IO handshake. Set it to your domain in production, e.g. `$env:CLIENT_ORIGIN="https://uobstrangers.com"`. |

```powershell
$env:PORT=4000; npm start
```

---

## 7. How matching works (and why it can't be cheated)

Everything authoritative happens on the server:

1. `university:verify` — the name is normalised (lowercase, punctuation stripped) and compared
   against the alias list. Success creates the socket's anonymous identity and nothing else.
   Five wrong attempts and the socket is dropped.
2. `queue:find` — the socket is pushed onto a FIFO queue. When two compatible users are waiting, the
   server creates a **room UUID, joins both sockets to that Socket.IO room**, and emits
   `match:found` with only the other person's stranger ID.
3. `chat:send` — the server reads the room **from its own state** (`user.roomId`), never from the
   client payload, and emits to `io.to(roomId)`. A client cannot name someone else's room, so it
   cannot read or write a conversation it is not part of.
4. Leaving (`chat:skip`, `chat:end`, `chat:block`, `chat:report`, or a disconnect) deletes the room,
   removes both sockets from it and notifies the partner. Rooms and queue entries are also swept on
   a timer so abandoned sessions never pile up.

### Socket event contract

| Direction | Event | Payload | Notes |
| --- | --- | --- | --- |
| C → S | `university:verify` | `{ name }` | ack `{ ok, strangerId?, error? }` |
| C → S | `queue:find` | `{}` | ack `{ ok, waiting }` |
| C → S | `queue:cancel` | `{}` | |
| C → S | `chat:send` | `{ text }` | ack `{ ok, id, ts }` or `{ ok:false, error, code }` |
| C → S | `chat:typing` | `{ isTyping }` | throttled to 1 event / 250 ms |
| C → S | `chat:skip` / `chat:end` / `chat:block` | `{}` | closes the room for both |
| C → S | `chat:report` | `{ reason, note }` | recorded in memory, then leaves |
| S → C | `connection:ok` | `{ requiresUniversity, presence }` | on connect |
| S → C | `session:verified` | `{ strangerId }` | |
| S → C | `match:found` | `{ strangerId, me, startedAt }` | |
| S → C | `chat:message` | `{ id, text, from, ts }` | `from` = sender's stranger ID |
| S → C | `chat:typing` | `{ from, isTyping }` | |
| S → C | `chat:partner-left` | `{ reason, message }` | other side left/disconnected |
| S → C | `chat:ended` | `{ reason, message }` | you left |
| S → C | `presence` | `{ online, waiting, chatting }` | every 5 s |

---

## 8. Privacy & security measures

Implemented:

- **No personal data collected** — no name, email, phone, roll number or device fingerprint. The only
  identifier is a random `Stranger NNN` label that is deleted with the session.
- **Nothing persisted** — no database, no chat logs, no cookies. Restarting the server erases
  everything.
- **Server-side authorisation** — rooms come from server state only; a socket that is not in a room
  cannot send or receive anything (`chat:send` outside a room returns `no-room`).
- **Payload validation** — events expect strings and are checked; text is normalised, control
  characters stripped, and truncated to 500 characters. Payloads over 4 KB are rejected by
  `maxHttpBufferSize`. React escapes message text, so HTML/script injection is not possible.
- **Spam protection** — minimum 400 ms between messages, max 6 messages per 4 s window, typing events
  throttled, report limit of 5 per session, 5 wrong university attempts = disconnect.
- **Report & block** — reports go to an in-memory log a moderator can watch in the server console;
  blocking ends the chat and permanently prevents that pair being matched again in the session.
- **Automatic cleanup** — disconnect closes the room, notifies the partner, frees the stranger ID;
  a 30 s sweeper removes abandoned rooms and stale queue entries.

Not covered (be honest with users about this):

- The university gate is self-declaration, not verification.
- There is no real moderation UI yet (reports only land in the console log).
- Rate limiting is per socket, not per IP, so a determined spammer can reconnect.
- Messages are never stored, which also means abuse cannot be reviewed later.

---

## 9. Why no MongoDB yet

Matching and chat are pure real-time state: they last minutes and then vanish. Keeping them in a
JavaScript `Map` means zero setup, instant matching and no privacy liability. Add a database only for
things that must outlive a restart — e.g. a moderation queue for reports:

```js
// examples only — not installed
const ReportSchema = new mongoose.Schema(
  { reason: String, note: String, createdAt: { type: Date, default: Date.now, expires: 604800 } },
  { versionKey: false },
);
```

Note that such a collection should deliberately **not** contain message text.

---

## 10. Customising

| Change | Where |
| --- | --- |
| Accepted university spellings | `server/constants.js` → `UNIVERSITY_ALIASES` |
| Message length / spam limits | `server/constants.js` |
| Colours, buttons, fields | `client/tailwind.config.js` + `.btn-accent` / `.field` in `client/src/index.css` |
| Copy ("Ready when you are", taglines…) | the matching component in `client/src/components/` |

---

## 11. Screenshots

| Chat (mobile) | Chat (desktop) | Report |
| --- | --- | --- |
| ![](docs/screen-chat-mobile.png) | ![](docs/screen-chat-desktop.png) | ![](docs/screen-report.png) |

---

## 12. Verify it yourself

With the backend running on `:3001`:

```powershell
cd server
npm run test:smoke
```

It exercises the real socket API with three simulated students and checks the university gate,
matching, delivery, typing, truncation, spam limits, room isolation, skip/end/block/report,
no-rematch-after-block, disconnect notification and the HTTP endpoints — **31/31 should pass**.

---

Built for University of Brahmanbaria students. Chat kindly; you are talking to a real person.
