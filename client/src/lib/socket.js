
import { io } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL;

export const socket = io(SERVER_URL, {
  autoConnect: true,
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 600,
  reconnectionDelayMax: 4000,
  timeout: 10000,
});

export function emitWithAck(event, payload = {}, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        ok: false,
        error: 'The server did not respond. Please try again.'
      });
    }, timeoutMs);

    socket.emit(event, payload, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      resolve(
        response || {
          ok: false,
          error: 'Unexpected response from server.'
        }
      );
    });
  });
}
