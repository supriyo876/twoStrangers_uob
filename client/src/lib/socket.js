import { io } from 'socket.io-client';

/**
 * One shared Socket.IO connection for the whole page.
 *
 * No URL is passed on purpose: the socket connects back to the same origin that
 * served the page. In development Vite proxies /socket.io to the Node server,
 * in production Express serves the built app. That means the browser never
 * needs to know the backend host and there are no cross-origin cookies.
 */
export const socket = io({
  autoConnect: true,
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 600,
  reconnectionDelayMax: 4000,
  timeout: 10000,
});

/**
 * Emit an event that expects an acknowledgement, with a timeout so the UI
 * never hangs if the server is unreachable.
 */
export function emitWithAck(event, payload = {}, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, error: 'The server did not respond. Please try again.' });
    }, timeoutMs);

    socket.emit(event, payload, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(response || { ok: false, error: 'Unexpected response from server.' });
    });
  });
}
