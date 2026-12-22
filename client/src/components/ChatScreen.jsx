import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Flag,
  Lock,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldQuestion,
} from 'lucide-react';
import MessageBubble from './MessageBubble';
import TypingDots from './TypingDots';
import ReportDialog from './ReportDialog';
import Dialog from './Dialog';

const MAX_LENGTH = 500;

export default function ChatScreen({
  myId,
  partner,
  messages,
  partnerTyping,
  connected,
  onSend,
  onTyping,
  onSkip,
  onEnd,
  onBlock,
  onReport,
}) {
  const [text, setText] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'end' | 'block' | null
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  // Keep the newest message (and the typing row) in view.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, partnerTyping]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleChange = (event) => {
    setText(event.target.value.slice(0, MAX_LENGTH));
    onTyping();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    const res = await onSend(value);
    if (res?.ok) setText('');
    setBusy(false);
    inputRef.current?.focus();
  };

  const runAction = async (fn) => {
    setBusy(true);
    await fn();
    setBusy(false);
    setConfirm(null);
  };

  const submitReport = async ({ reason, note }) => {
    setBusy(true);
    await onReport({ reason, note });
    setBusy(false);
    setReportOpen(false);
  };

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {/* ---------- conversation header ---------- */}
      <div className="flex items-center gap-3 border-b border-neutral-100 py-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-semibold text-neutral-500">
          <ShieldQuestion size={16} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-tight text-neutral-900">
            {partner || 'Stranger'}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-neutral-500">
            {partnerTyping ? (
              <>
                <TypingDots /> typing…
              </>
            ) : (
              <>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    connected ? 'bg-emerald-500' : 'bg-neutral-300'
                  }`}
                />
                {connected ? 'Connected · anonymous' : 'Reconnecting…'}
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSkip}
            disabled={busy}
            title="Find another stranger"
            aria-label="Find another stranger"
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-2 text-xs font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50 md:px-3"
          >
            <RefreshCw size={16} />
            <span className="hidden md:inline">Find Another</span>
          </button>
          <IconButton label="Report this stranger" onClick={() => setReportOpen(true)} disabled={busy}>
            <Flag size={16} />
          </IconButton>
          <IconButton label="Block this stranger" onClick={() => setConfirm('block')} disabled={busy}>
            <Ban size={16} />
          </IconButton>
          <button
            type="button"
            onClick={() => setConfirm('end')}
            disabled={busy}
            className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600 transition hover:border-neutral-300 hover:text-neutral-900 disabled:opacity-50"
          >
            <PhoneOff size={14} />
            <span className="hidden sm:inline">End Chat</span>
          </button>
        </div>
      </div>

      {/* ---------- messages ---------- */}
      <div className="scroll-slim min-h-0 flex-1 overflow-y-auto py-4">
        <div className="flex min-h-full flex-col justify-end gap-2">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-400">
              <Lock size={16} />
            </span>
            <p className="mt-3 text-sm font-medium text-neutral-700">
              You&apos;re chatting with {partner}
            </p>
            <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-neutral-400">
              Say hi. Nothing here is saved, and nobody can see your real name.
            </p>
          </div>
        ) : (
          messages.map((message, index) => {
            const isMine = message.from === myId;
            const previous = messages[index - 1];
            const showLabel = !previous || previous.from !== message.from;
            return (
              <MessageBubble
                key={message.id || `${message.ts}-${index}`}
                message={message}
                isMine={isMine}
                showLabel={showLabel}
              />
            );
          })
        )}
        <div ref={bottomRef} />
        </div>
      </div>

      {/* ---------- composer ---------- */}
      <form onSubmit={handleSubmit} className="border-t border-neutral-100 pb-1 pt-3">
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={handleChange}
            maxLength={MAX_LENGTH}
            autoComplete="off"
            placeholder={`Message ${partner || 'stranger'}…`}
            aria-label="Message"
            className="field flex-1"
          />
          <button
            type="submit"
            disabled={!text.trim() || busy}
            aria-label="Send message"
            className="btn-accent h-[46px] w-[46px] shrink-0 rounded-full p-0"
          >
            <Send size={16} />
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between px-1 text-[10px] text-neutral-400">
          <span>Anonymous · messages are never stored</span>
          {text.length > MAX_LENGTH - 100 ? (
            <span className="tabular-nums">
              {text.length}/{MAX_LENGTH}
            </span>
          ) : null}
        </div>
      </form>

      {/* ---------- modals ---------- */}
      <ReportDialog
        open={reportOpen}
        strangerId={partner}
        busy={busy}
        onClose={() => setReportOpen(false)}
        onSubmit={submitReport}
      />

      <Dialog
        open={confirm === 'end'}
        title="End this chat?"
        description="The conversation closes for both of you and your messages disappear."
        onClose={() => setConfirm(null)}
        footer={
          <>
            <button type="button" className="btn-quiet" onClick={() => setConfirm(null)}>
              Keep chatting
            </button>
            <button
              type="button"
              className="btn-accent"
              onClick={() => runAction(onEnd)}
              disabled={busy}
            >
              End chat
            </button>
          </>
        }
      />

      <Dialog
        open={confirm === 'block'}
        title={`Block ${partner || 'this stranger'}?`}
        description="You won't be matched with this student again during this session. The chat ends immediately."
        onClose={() => setConfirm(null)}
        footer={
          <>
            <button type="button" className="btn-quiet" onClick={() => setConfirm(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-accent"
              onClick={() => runAction(onBlock)}
              disabled={busy}
            >
              Block
            </button>
          </>
        }
      />
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="rounded-full p-2 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50"
    >
      {children}
    </button>
  );
}
