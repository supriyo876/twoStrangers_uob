import { useCallback, useEffect, useRef, useState } from 'react';
import { socket, emitWithAck } from '../lib/socket';

/**
 * All chat state for the single page lives here.
 *
 * phases: 'welcome' -> 'lobby' -> 'searching' -> 'chat' -> 'ended'
 */
export function useStrangerChat() {
  const [phase, setPhase] = useState('welcome');
  const [connected, setConnected] = useState(socket.connected);
  const [myId, setMyId] = useState(null); // e.g. "Stranger 214"
  const [partner, setPartner] = useState(null); // e.g. "Stranger 512"
  const [messages, setMessages] = useState([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [presence, setPresence] = useState({ online: 0, waiting: 0, chatting: 0 });
  const [notice, setNotice] = useState(null); // { tone: 'info' | 'error', text }
  const [endingReason, setEndingReason] = useState(null);

  const partnerRef = useRef(null);
  const typingTimer = useRef(null);
  const partnerTypingTimer = useRef(null);
  const lastTypingEmit = useRef(0);
  const wasVerified = useRef(false);
  // True while "Find Another" is closing the old room and opening a new search,
  // so the "chat ended" events that the skip produces don't flash the ended screen.
  const autoSearching = useRef(false);

  const clearPartnerTypingTimer = () => {
    if (partnerTypingTimer.current) {
      clearTimeout(partnerTypingTimer.current);
      partnerTypingTimer.current = null;
    }
  };

  /* ----------------------------- socket wiring ---------------------------- */

  useEffect(() => {
    const onConnect = async () => {
      setConnected(true);
      // A reconnect gives us a brand-new server-side session, so re-verify
      // silently (the identity is anonymous anyway) and drop back to the lobby.
      if (wasVerified.current) {
        const res = await emitWithAck('university:verify', { name: 'UOB' });
        if (res.ok) {
          setMyId(res.strangerId);
          setPartner(null);
          partnerRef.current = null;
          setMessages([]);
          setPhase('lobby');
          setNotice({ tone: 'info', text: 'Reconnected. You can find a new stranger.' });
        }
      }
    };

    const onDisconnect = () => {
      setConnected(false);
      setPartnerTyping(false);
      clearPartnerTypingTimer();
      setNotice({ tone: 'error', text: 'Connection lost. Reconnecting…' });
    };

    const onPresence = (stats) => setPresence(stats);

    const onVerified = ({ strangerId }) => {
      wasVerified.current = true;
      setMyId(strangerId);
    };

    const onSearching = () => setPhase('searching');

    const onMatch = ({ strangerId, me }) => {
      partnerRef.current = strangerId;
      setPartner(strangerId);
      setMyId((current) => current || me);
      setMessages([]);
      setPartnerTyping(false);
      setEndingReason(null);
      setNotice(null);
      setPhase('chat');
    };

    const onMessage = (message) => {
      setMessages((prev) => [...prev, message]);
      setPartnerTyping(false);
      clearPartnerTypingTimer();
    };

    const onTyping = ({ from, isTyping }) => {
      if (!from || from !== partnerRef.current) return;
      setPartnerTyping(Boolean(isTyping));
      clearPartnerTypingTimer();
      if (isTyping) {
        partnerTypingTimer.current = setTimeout(() => setPartnerTyping(false), 4000);
      }
    };

    const onPartnerLeft = ({ message }) => {
      partnerRef.current = null;
      setPartner(null);
      setPartnerTyping(false);
      clearPartnerTypingTimer();
      if (autoSearching.current) return; // already looking for someone new
      setEndingReason(message || 'The chat has ended.');
      setPhase('ended');
    };

    const onEnded = ({ message }) => {
      partnerRef.current = null;
      setPartner(null);
      setPartnerTyping(false);
      clearPartnerTypingTimer();
      if (autoSearching.current) return;
      setEndingReason(message || 'Chat ended.');
      setPhase('ended');
    };

    const onQueueStopped = () => setPhase((p) => (p === 'searching' ? 'lobby' : p));

    const onExpired = ({ message }) => {
      wasVerified.current = false;
      setMyId(null);
      partnerRef.current = null;
      setPartner(null);
      setMessages([]);
      setPhase('welcome');
      setNotice({ tone: 'error', text: message || 'Your session expired.' });
    };

    const onRejected = ({ message }) => {
      wasVerified.current = false;
      setPhase('welcome');
      setNotice({ tone: 'error', text: message });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('presence', onPresence);
    socket.on('session:verified', onVerified);
    socket.on('queue:searching', onSearching);
    socket.on('queue:stopped', onQueueStopped);
    socket.on('match:found', onMatch);
    socket.on('chat:message', onMessage);
    socket.on('chat:typing', onTyping);
    socket.on('chat:partner-left', onPartnerLeft);
    socket.on('chat:ended', onEnded);
    socket.on('session:expired', onExpired);
    socket.on('session:rejected', onRejected);

    if (socket.connected) onConnect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('presence', onPresence);
      socket.off('session:verified', onVerified);
      socket.off('queue:searching', onSearching);
      socket.off('queue:stopped', onQueueStopped);
      socket.off('match:found', onMatch);
      socket.off('chat:message', onMessage);
      socket.off('chat:typing', onTyping);
      socket.off('chat:partner-left', onPartnerLeft);
      socket.off('chat:ended', onEnded);
      socket.off('session:expired', onExpired);
      socket.off('session:rejected', onRejected);
      clearPartnerTypingTimer();
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, []);

  /* -------------------------------- actions ------------------------------- */

  const verifyUniversity = useCallback(async (name) => {
    const res = await emitWithAck('university:verify', { name });
    if (res.ok) {
      wasVerified.current = true;
      setMyId(res.strangerId);
      setNotice(null);
      setPhase('lobby');
    } else {
      setNotice({ tone: 'error', text: res.error || 'That university is not allowed.' });
    }
    return res;
  }, []);

  const findStranger = useCallback(async () => {
    setNotice(null);
    setPhase('searching');
    const res = await emitWithAck('queue:find');
    if (!res.ok) {
      setPhase('lobby');
      setNotice({ tone: 'error', text: res.error || 'Could not start searching.' });
    }
    return res;
  }, []);

  const cancelSearch = useCallback(async () => {
    setPhase('lobby');
    await emitWithAck('queue:cancel');
  }, []);

  const sendMessage = useCallback(async (text) => {
    const clean = String(text || '').trim();
    if (!clean) return { ok: false, error: 'Write something first.' };
    const res = await emitWithAck('chat:send', { text: clean });
    if (!res.ok && res.error) setNotice({ tone: 'info', text: res.error });
    return res;
  }, []);

  const notifyTyping = useCallback(() => {
    if (!partnerRef.current) return;
    const now = Date.now();
    if (now - lastTypingEmit.current > 900) {
      lastTypingEmit.current = now;
      socket.emit('chat:typing', { isTyping: true });
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      lastTypingEmit.current = 0;
      socket.emit('chat:typing', { isTyping: false });
    }, 1500);
  }, []);

  const leaveChat = useCallback(async (event) => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    socket.emit('chat:typing', { isTyping: false });
    const res = await emitWithAck(event);
    return res;
  }, []);

  const skipStranger = useCallback(() => leaveChat('chat:skip'), [leaveChat]);
  const endChat = useCallback(() => leaveChat('chat:end'), [leaveChat]);
  const blockStranger = useCallback(() => leaveChat('chat:block'), [leaveChat]);

  const reportStranger = useCallback(
    async ({ reason, note }) => {
      const res = await emitWithAck('chat:report', { reason, note });
      if (res.ok) {
        setNotice({ tone: 'info', text: res.message || 'Report sent.' });
      } else {
        setNotice({ tone: 'error', text: res.error || 'Could not send the report.' });
      }
      return res;
    },
    [],
  );

  /** From the "ended" screen: search again with the same anonymous identity. */
  const searchAgain = useCallback(async () => {
    setEndingReason(null);
    setMessages([]);
    await findStranger();
  }, [findStranger]);

  /**
   * "Find Another" while chatting: close the current room and immediately
   * look for someone new (skip + search in one click).
   */
  const findNext = useCallback(async () => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    autoSearching.current = true;
    setMessages([]);
    setEndingReason(null);
    setNotice(null);
    setPartnerTyping(false);
    clearPartnerTypingTimer();
    setPhase('searching');

    socket.emit('chat:typing', { isTyping: false });
    await emitWithAck('chat:skip'); // server closes the room for both sides
    partnerRef.current = null;
    setPartner(null);

    const res = await emitWithAck('queue:find');
    autoSearching.current = false;
    if (!res.ok) {
      setPhase('lobby');
      setNotice({ tone: 'error', text: res.error || 'Could not start searching.' });
    }
    return res;
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  return {
    phase,
    connected,
    myId,
    partner,
    messages,
    partnerTyping,
    presence,
    notice,
    endingReason,
    actions: {
      verifyUniversity,
      findStranger,
      cancelSearch,
      sendMessage,
      notifyTyping,
      skipStranger,
      findNext,
      endChat,
      blockStranger,
      reportStranger,
      searchAgain,
      dismissNotice,
    },
  };
}
