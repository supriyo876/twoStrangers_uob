import { useEffect, useState } from 'react';
import { useStrangerChat } from './hooks/useStrangerChat';
import WelcomeScreen from './components/WelcomeScreen';
import LobbyScreen from './components/LobbyScreen';
import SearchingScreen from './components/SearchingScreen';
import ChatScreen from './components/ChatScreen';
import EndedScreen from './components/EndedScreen';

export default function App() {
  const {
    phase,
    connected,
    myId,
    partner,
    messages,
    partnerTyping,
    presence,
    notice,
    endingReason,
    actions,
  } = useStrangerChat();

  const [busy, setBusy] = useState(false);
  const isChat = phase === 'chat';
  // On the welcome screen the error belongs under the input, not in a toast.
  const inlineError = phase === 'welcome' && notice?.tone === 'error' ? notice.text : null;

  const withBusy = (fn) => async (...args) => {
    setBusy(true);
    try {
      return await fn(...args);
    } finally {
      setBusy(false);
    }
  };

  const findStranger = withBusy(actions.findStranger);

  return (
    <div className="flex h-dvh flex-col bg-white text-neutral-900">
      <Header connected={connected} presence={presence} />

      <main
        className={`mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-4 sm:px-6 ${
          isChat ? 'overflow-hidden' : 'scroll-slim overflow-y-auto'
        }`}
      >
        {phase === 'welcome' ? (
          <WelcomeScreen
            busy={busy}
            error={inlineError}
            onSubmit={withBusy(actions.verifyUniversity)}
          />
        ) : null}

        {phase === 'lobby' ? (
          <LobbyScreen myId={myId} presence={presence} busy={busy} onFind={findStranger} />
        ) : null}

        {phase === 'searching' ? (
          <SearchingScreen presence={presence} onCancel={actions.cancelSearch} />
        ) : null}

        {phase === 'chat' ? (
          <ChatScreen
            myId={myId}
            partner={partner}
            messages={messages}
            partnerTyping={partnerTyping}
            connected={connected}
            onSend={actions.sendMessage}
            onTyping={actions.notifyTyping}
            onSkip={withBusy(actions.findNext)}
            onEnd={withBusy(actions.endChat)}
            onBlock={withBusy(actions.blockStranger)}
            onReport={actions.reportStranger}
          />
        ) : null}

        {phase === 'ended' ? (
          <EndedScreen
            reason={endingReason}
            myId={myId}
            busy={busy}
            onSearchAgain={withBusy(actions.searchAgain)}
          />
        ) : null}
      </main>

      {!isChat ? (
        <footer className="shrink-0 px-4 pb-5 pt-2 text-center">
          <p className="text-[11px] leading-relaxed text-neutral-400">
            Anonymous · no accounts · no saved messages
          </p>
          <p className="mt-1 text-[10px] text-neutral-300">
            For University of Brahmanbaria students only
          </p>
        </footer>
      ) : null}

      <Toast notice={notice} hidden={Boolean(inlineError)} onDismiss={actions.dismissNotice} />
    </div>
  );
}

/* ------------------------------- chrome -------------------------------- */

function Header({ connected, presence }) {
  return (
    <header className="shrink-0 border-b border-neutral-100">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent text-[11px] font-bold text-white">
            U
          </span>
          <span className="text-sm font-semibold tracking-tight text-neutral-900">
            UOB Strangers
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="pill tabular-nums" title={connected ? 'Connected' : 'Reconnecting…'}>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connected ? 'bg-emerald-500' : 'bg-neutral-300 animate-pulse-soft'
              }`}
            />
            {connected
              ? `${presence.online || 0} online`
              : 'Reconnecting…'}
          </span>
        </div>
      </div>
    </header>
  );
}

function Toast({ notice, hidden, onDismiss }) {
  useEffect(() => {
    if (!notice || hidden) return undefined;
    const id = setTimeout(onDismiss, 4500);
    return () => clearTimeout(id);
  }, [notice, hidden, onDismiss]);

  if (!notice || hidden) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <div
        role="status"
        className={`pointer-events-auto animate-fade-up rounded-full border px-4 py-2 text-[13px] shadow-sm ${
          notice.tone === 'error'
            ? 'border-red-200 bg-white text-red-600'
            : 'border-neutral-200 bg-white text-neutral-600'
        }`}
      >
        {notice.text}
      </div>
    </div>
  );
}
