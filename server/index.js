/**
 * UOB Strangers — server
 * Node.js + Express + Socket.IO, in-memory matching (no database, no accounts).
 */

const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { randomUUID } = require('crypto');

const { Store } = require('./store');
const {
  MAX_MESSAGE_LENGTH,
  MIN_MESSAGE_INTERVAL_MS,
  MESSAGE_BURST,
  MESSAGE_BURST_WINDOW_MS,
  MAX_REPORTS_PER_SESSION,
  MAX_SOCKET_BUFFER,
  ROOM_IDLE_SWEEP_MS,
  PRESENCE_BROADCAST_MS,
  isAllowedUniversity,
} = require('./constants');

const PORT = Number(process.env.PORT) || 3001;
// "*" is fine for local development. In production set CLIENT_ORIGIN to your domain.
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_ORIGIN, methods: ['GET', 'POST'] },
  maxHttpBufferSize: MAX_SOCKET_BUFFER,
  pingInterval: 20000,
  pingTimeout: 25000,
});

app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json({ limit: '8kb' }));

const store = new Store();

/* ------------------------------- helpers -------------------------------- */

const REASONS = {
  skipped: 'The other student looked for someone new.',
  ended: 'The other student ended the chat.',
  left: 'The other student left the chat.',
  disconnected: 'The other student disconnected.',
  blocked: 'You blocked this stranger.',
  reported: 'You reported this stranger and left the chat.',
  partnerBlocked: 'The chat was closed.',
  idle: 'The chat timed out.',
};

function fail(message, code = 'invalid') {
  return { ok: false, error: message, code };
}

const ok = (extra = {}) => ({ ok: true, ...extra });

/** Reject any chat action from a socket that has not passed the university gate. */
function requireUser(socket) {
  const user = store.getUser(socket.id);
  if (!user) {
    socket.emit('session:expired', { message: 'Please enter your university name again.' });
    return null;
  }
  return user;
}

/** Basic anti-spam: per-socket cooldown + burst window. */
function spamCheck(user) {
  const now = Date.now();
  user.messageTimes = user.messageTimes.filter((t) => now - t < MESSAGE_BURST_WINDOW_MS);
  if (user.messageTimes.length >= MESSAGE_BURST) {
    const waitMs = MESSAGE_BURST_WINDOW_MS - (now - user.messageTimes[0]);
    return fail(`Slow down a little. Try again in ${Math.ceil(waitMs / 1000)}s.`, 'rate-limit');
  }
  const last = user.messageTimes[user.messageTimes.length - 1] || 0;
  if (now - last < MIN_MESSAGE_INTERVAL_MS) {
    return fail('Slow down a little.', 'rate-limit');
  }
  user.messageTimes.push(now);
  return null;
}

/** Sanitise incoming chat text: strings only, control chars stripped, length capped. */
function cleanText(raw) {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const stripped = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  return stripped.replace(/\s+/g, ' ').trim().slice(0, MAX_MESSAGE_LENGTH);
}

function broadcastPresence() {
  io.emit('presence', store.stats());
}

/**
 * Close the room for BOTH members and tell each side what happened.
 * `actorId` gets `chat:ended`, the partner gets `chat:partner-left`.
 */
function closeRoom(socket, reason, actorReason = reason) {
  const user = store.getUser(socket.id);
  if (!user || !user.roomId) return false;
  const roomId = user.roomId;
  const room = store.getRoom(roomId);
  const partner = store.partnerOf(socket.id);

  store.destroyRoom(roomId);
  if (room) socket.leave(roomId);
  if (partner) {
    const partnerSocket = io.sockets.sockets.get(partner.id);
    if (partnerSocket) {
      partnerSocket.leave(roomId);
      partnerSocket.emit('chat:partner-left', {
        reason,
        message: REASONS[reason] || REASONS.left,
      });
    }
  }
  socket.emit('chat:ended', { reason: actorReason, message: REASONS[actorReason] || '' });
  broadcastPresence();
  return true;
}

function tryMatch() {
  const pair = store.takePair();
  if (!pair) return false;
  const [a, b] = pair;
  const room = store.createRoom(a, b);

  const socketA = io.sockets.sockets.get(a.id);
  const socketB = io.sockets.sockets.get(b.id);
  if (!socketA || !socketB) {
    // One of them vanished mid-match — clean up and keep looking.
    store.destroyRoom(room.id);
    if (socketA) store.enqueue(a.id);
    if (socketB) store.enqueue(b.id);
    return tryMatch();
  }

  socketA.join(room.id);
  socketB.join(room.id);

  socketA.emit('match:found', {
    strangerId: b.strangerId,
    me: a.strangerId,
    startedAt: room.createdAt,
  });
  socketB.emit('match:found', {
    strangerId: a.strangerId,
    me: b.strangerId,
    startedAt: room.createdAt,
  });

  broadcastPresence();
  return true;
}

/* ------------------------------- REST bits ------------------------------- */

app.get('/api/health', (_req, res) => res.json({ ok: true, uptime: process.uptime() }));
app.get('/api/stats', (_req, res) => res.json(store.stats()));

// Serve the built React app in production (single-page app -> one index.html).
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    return res.sendFile(path.join(clientDist, 'index.html'));
  });
}

/* ------------------------------- sockets -------------------------------- */

io.on('connection', (socket) => {
  let failedAttempts = 0;

  socket.emit('connection:ok', { requiresUniversity: true, presence: store.stats() });

  /* ---------- 1. university gate (self-declaration) ---------- */
  socket.on('university:verify', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const name = payload && typeof payload.name === 'string' ? payload.name : '';

    // Idempotent: re-verifying just returns the existing anonymous identity.
    const existing = store.getUser(socket.id);
    if (existing) return reply(ok({ strangerId: existing.strangerId }));

    if (!isAllowedUniversity(name)) {
      failedAttempts += 1;
      if (failedAttempts >= 5) {
        socket.emit('session:rejected', {
          message: 'Too many incorrect attempts. Please refresh the page.',
        });
        socket.disconnect(true);
      }
      return reply(
        fail('Only University of Brahmanbaria students can enter. Try "UOB".', 'wrong-university'),
      );
    }

    const user = store.createUser(socket.id);
    socket.emit('session:verified', { strangerId: user.strangerId });
    broadcastPresence();
    return reply(ok({ strangerId: user.strangerId }));
  });

  /* ---------- 2. find a stranger ---------- */
  socket.on('queue:find', (_payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const user = requireUser(socket);
    if (!user) return reply(fail('Not verified.', 'unverified'));
    if (user.roomId) return reply(fail('You are already in a chat.', 'already-chatting'));

    store.enqueue(socket.id);
    broadcastPresence();

    if (!tryMatch()) {
      socket.emit('queue:searching');
      return reply(ok({ waiting: true }));
    }
    return reply(ok({ waiting: false }));
  });

  socket.on('queue:cancel', (_payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    if (!store.getUser(socket.id)) return reply(fail('Not verified.', 'unverified'));
    store.dequeue(socket.id);
    socket.emit('queue:stopped');
    broadcastPresence();
    return reply(ok());
  });

  /* ---------- 3. messaging ---------- */
  socket.on('chat:send', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const user = requireUser(socket);
    if (!user) return reply(fail('Not verified.', 'unverified'));

    const room = user.roomId ? store.getRoom(user.roomId) : null;
    if (!room) return reply(fail('You are not in a chat.', 'no-room'));

    const limited = spamCheck(user);
    if (limited) return reply(limited);

    const text = cleanText(payload && payload.text);
    if (!text) return reply(fail('Message is empty.', 'empty'));

    const message = {
      id: randomUUID(),
      text,
      from: user.strangerId,
      ts: Date.now(),
    };

    store.touchRoom(room.id);
    // Only members of this room receive it — the room comes from server state,
    // never from the client, so nobody can address someone else's chat.
    io.to(room.id).emit('chat:message', message);
    // Clear the partner's typing indicator.
    socket.to(room.id).emit('chat:typing', { from: user.strangerId, isTyping: false });
    return reply(ok({ id: message.id, ts: message.ts }));
  });

  socket.on('chat:typing', (payload) => {
    const user = store.getUser(socket.id);
    if (!user || !user.roomId) return;
    const now = Date.now();
    if (now - user.typingAt < 250) return; // throttle typing events
    user.typingAt = now;
    const isTyping = Boolean(payload && payload.isTyping);
    socket.to(user.roomId).emit('chat:typing', { from: user.strangerId, isTyping });
    store.touchRoom(user.roomId);
  });

  /* ---------- 4. leave: skip / end / report / block ---------- */
  socket.on('chat:skip', (_payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const user = requireUser(socket);
    if (!user) return reply(fail('Not verified.', 'unverified'));
    const closed = closeRoom(socket, 'skipped');
    if (!closed) return reply(fail('You are not in a chat.', 'no-room'));
    return reply(ok());
  });

  socket.on('chat:end', (_payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const user = requireUser(socket);
    if (!user) return reply(fail('Not verified.', 'unverified'));
    const closed = closeRoom(socket, 'ended');
    if (!closed) return reply(fail('You are not in a chat.', 'no-room'));
    return reply(ok());
  });

  socket.on('chat:block', (_payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const user = requireUser(socket);
    if (!user) return reply(fail('Not verified.', 'unverified'));

    const partner = store.partnerOf(socket.id);
    if (!partner) return reply(fail('You are not in a chat.', 'no-room'));

    store.block(user.strangerId, partner.strangerId);
    closeRoom(socket, 'partnerBlocked', 'blocked');
    // Never re-match these two for the rest of the session.
    return reply(ok({ blocked: partner.strangerId }));
  });

  socket.on('chat:report', (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const user = requireUser(socket);
    if (!user) return reply(fail('Not verified.', 'unverified'));
    if (user.reportCount >= MAX_REPORTS_PER_SESSION) {
      return reply(fail('You have reached the report limit for this session.', 'report-limit'));
    }

    const partner = store.partnerOf(socket.id);
    const reasonRaw = payload && payload.reason;
    const noteRaw = payload && payload.note;
    const reason = typeof reasonRaw === 'string' ? reasonRaw.slice(0, 60) : 'other';
    const note = typeof noteRaw === 'string' ? noteRaw.replace(/\s+/g, ' ').slice(0, 200) : '';

    user.reportCount += 1;
    // Stored in memory only, for a human moderator looking at the live process.
    store.reports.push({
      at: Date.now(),
      reason,
      note,
      reporter: user.strangerId,
      reported: partner ? partner.strangerId : 'unknown',
    });
    console.info(
      `[report] ${user.strangerId} -> ${partner ? partner.strangerId : 'unknown'} :: ${reason}${
        note ? ` :: ${note}` : ''
      }`,
    );

    if (partner) closeRoom(socket, 'partnerBlocked', 'reported');
    return reply(ok({ message: 'Thanks — your report was recorded.' }));
  });

  /* ---------- 5. cleanup ---------- */
  socket.on('disconnect', () => {
    const user = store.getUser(socket.id);
    if (!user) return;
    if (user.roomId) {
      const partner = store.partnerOf(socket.id);
      const roomId = user.roomId;
      store.destroyRoom(roomId);
      if (partner) {
        const partnerSocket = io.sockets.sockets.get(partner.id);
        if (partnerSocket) {
          partnerSocket.leave(roomId);
          partnerSocket.emit('chat:partner-left', {
            reason: 'disconnected',
            message: REASONS.disconnected,
          });
        }
      }
    }
    store.removeUser(socket.id);
    broadcastPresence();
  });

  socket.on('error', (err) => console.warn('[socket error]', err && err.message));
});

/* ------------------------------ intervals ------------------------------- */

setInterval(() => store.sweep(), ROOM_IDLE_SWEEP_MS).unref();
setInterval(broadcastPresence, PRESENCE_BROADCAST_MS).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  UOB Strangers server running on http://localhost:${PORT}`);
  console.log(`  CORS origin: ${CLIENT_ORIGIN}`);
  if (fs.existsSync(clientDist)) console.log('  Serving built client from client/dist');
  console.log('');
});

module.exports = { app, server, io };
