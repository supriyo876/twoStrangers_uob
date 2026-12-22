/**
 * In-memory state for UOB Strangers.
 *
 * NOTHING is persisted: no messages, no identities, no accounts.
 * All state disappears when the process restarts.
 */

const { randomUUID } = require('crypto');

class Store {
  constructor() {
    /** @type {Map<string, User>} socket.id -> user */
    this.users = new Map();
    /** @type {Map<string, Room>} roomId -> room */
    this.rooms = new Map();
    /** @type {string[]} socket ids waiting for a partner (FIFO) */
    this.queue = [];
    /** @type {Set<string>} stranger ids currently in use, e.g. "Stranger 214" */
    this.strangerIdsInUse = new Set();
    /** @type {Map<string, Set<string>>} strangerId -> set of blocked stranger ids */
    this.blockedPairs = new Map();
    /** @type {{ at: number, reason: string, note: string }[]} recent reports (memory only) */
    this.reports = [];
  }

  /* ------------------------------ identities ------------------------------ */

  createUser(socketId) {
    const user = {
      id: socketId,
      strangerId: this.issueStrangerId(),
      joinedAt: Date.now(),
      roomId: null,
      queuedAt: null,
      messageTimes: [],
      typingAt: 0,
      reportCount: 0,
    };
    this.users.set(socketId, user);
    return user;
  }

  issueStrangerId() {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const n = 100 + Math.floor(Math.random() * 900); // 100 - 999
      const label = `Stranger ${n}`;
      if (!this.strangerIdsInUse.has(label)) {
        this.strangerIdsInUse.add(label);
        return label;
      }
    }
    // Extremely unlikely fallback: make the label unique with a suffix.
    const label = `Stranger ${100 + Math.floor(Math.random() * 900)}-${randomUUID().slice(0, 2)}`;
    this.strangerIdsInUse.add(label);
    return label;
  }

  getUser(socketId) {
    return this.users.get(socketId) || null;
  }

  removeUser(socketId) {
    const user = this.users.get(socketId);
    if (!user) return null;
    this.strangerIdsInUse.delete(user.strangerId);
    this.users.delete(socketId);
    this.dequeue(socketId);
    return user;
  }

  /* -------------------------------- queue -------------------------------- */

  enqueue(socketId) {
    if (!this.queue.includes(socketId)) {
      this.queue.push(socketId);
      const user = this.getUser(socketId);
      if (user) user.queuedAt = Date.now();
    }
  }

  dequeue(socketId) {
    const index = this.queue.indexOf(socketId);
    if (index !== -1) this.queue.splice(index, 1);
    const user = this.getUser(socketId);
    if (user) user.queuedAt = null;
  }

  /**
   * Pull the next two compatible waiting users.
   * Users who left, entered a room, or blocked each other are skipped.
   */
  takePair() {
    this.queue = this.queue.filter((id) => {
      const user = this.users.get(id);
      return Boolean(user) && !user.roomId;
    });

    for (let i = 0; i < this.queue.length; i += 1) {
      for (let j = i + 1; j < this.queue.length; j += 1) {
        const a = this.users.get(this.queue[i]);
        const b = this.users.get(this.queue[j]);
        if (!a || !b) continue;
        if (this.hasBlocked(a, b)) continue;
        this.dequeue(a.id);
        this.dequeue(b.id);
        return [a, b];
      }
    }
    return null;
  }

  hasBlocked(a, b) {
    const set = this.blockedPairs.get(a.strangerId);
    return Boolean(set && set.has(b.strangerId));
  }

  block(blockerId, targetId) {
    if (!this.blockedPairs.has(blockerId)) this.blockedPairs.set(blockerId, new Set());
    this.blockedPairs.get(blockerId).add(targetId);
  }

  /* -------------------------------- rooms -------------------------------- */

  createRoom(a, b) {
    const room = {
      id: randomUUID(),
      members: [a.id, b.id],
      createdAt: Date.now(),
      lastActivity: Date.now(),
    };
    this.rooms.set(room.id, room);
    a.roomId = room.id;
    b.roomId = room.id;
    return room;
  }

  getRoom(roomId) {
    return this.rooms.get(roomId) || null;
  }

  partnerOf(socketId) {
    const user = this.getUser(socketId);
    if (!user || !user.roomId) return null;
    const room = this.getRoom(user.roomId);
    if (!room) return null;
    const otherId = room.members.find((id) => id !== socketId);
    return otherId ? this.getUser(otherId) : null;
  }

  destroyRoom(roomId) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    room.members.forEach((id) => {
      const user = this.users.get(id);
      if (user && user.roomId === roomId) user.roomId = null;
    });
    this.rooms.delete(roomId);
    return room;
  }

  touchRoom(roomId) {
    const room = this.getRoom(roomId);
    if (room) room.lastActivity = Date.now();
  }

  /* -------------------------------- stats -------------------------------- */

  stats() {
    return {
      online: this.users.size,
      waiting: this.queue.length,
      chatting: [...this.rooms.values()].length,
    };
  }

  /* ------------------------------ housekeeping ---------------------------- */

  sweep() {
    const now = Date.now();
    // Drop abandoned rooms (nobody left / silent too long).
    for (const room of [...this.rooms.values()]) {
      const alive = room.members.filter((id) => this.users.has(id));
      const stale = now - room.lastActivity > 10 * 60 * 1000;
      if (alive.length < 2 || stale) this.destroyRoom(room.id);
    }
    // Drop users who waited too long.
    for (const id of [...this.queue]) {
      const user = this.users.get(id);
      if (!user || !user.queuedAt || now - user.queuedAt > 5 * 60 * 1000) this.dequeue(id);
    }
    // Keep the report log tiny.
    if (this.reports.length > 500) this.reports = this.reports.slice(-200);
  }
}

module.exports = { Store };
