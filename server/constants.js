/**
 * Shared server-side constants and the university (self-declaration) check.
 * Everything here is intentionally simple and in-memory — no database.
 */

// Allowed answers for the "university name" gate (self-declaration, not verification).
const UNIVERSITY_ALIASES = [
  'uob',
  'universityofbrahmanbaria',
  'brahmanbariauniversity',
  'uobuniversityofbrahmanbaria',
  'universityofbrahmanbariabd',
];

// Privacy / safety limits
const MAX_MESSAGE_LENGTH = 500;
const MIN_MESSAGE_INTERVAL_MS = 400; // spam guard: one message per 400ms
const MESSAGE_BURST = 6; // ...and no more than 6 messages per window
const MESSAGE_BURST_WINDOW_MS = 4000;
const MAX_REPORTS_PER_SESSION = 5;
const MAX_SOCKET_BUFFER = 4 * 1024; // 4KB max payload per event

// Housekeeping
const ROOM_IDLE_SWEEP_MS = 30 * 1000;
const ROOM_MAX_IDLE_MS = 10 * 60 * 1000; // abandoned rooms die after 10 min of silence
const QUEUE_TIMEOUT_MS = 5 * 60 * 1000; // stop waiting after 5 minutes
const PRESENCE_BROADCAST_MS = 5000;

/**
 * Normalise free text so "UOB", "uob ", "U.O.B." and
 * "University of Brahmanbaria" all pass the gate.
 */
function normaliseName(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function isAllowedUniversity(raw) {
  return UNIVERSITY_ALIASES.includes(normaliseName(raw));
}

module.exports = {
  UNIVERSITY_ALIASES,
  MAX_MESSAGE_LENGTH,
  MIN_MESSAGE_INTERVAL_MS,
  MESSAGE_BURST,
  MESSAGE_BURST_WINDOW_MS,
  MAX_REPORTS_PER_SESSION,
  MAX_SOCKET_BUFFER,
  ROOM_IDLE_SWEEP_MS,
  ROOM_MAX_IDLE_MS,
  QUEUE_TIMEOUT_MS,
  PRESENCE_BROADCAST_MS,
  normaliseName,
  isAllowedUniversity,
};
