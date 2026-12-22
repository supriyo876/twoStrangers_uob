function formatTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * One chat bubble. Text is rendered as a plain string (React escapes it),
 * so no HTML from the other student can ever run here.
 */
export default function MessageBubble({ message, isMine, showLabel }) {
  return (
    <div className={`flex w-full flex-col ${isMine ? 'items-end' : 'items-start'}`}>
      {showLabel && !isMine ? (
        <span className="mb-1 ml-1 text-[11px] font-medium text-neutral-400">{message.from}</span>
      ) : null}

      <div
        className={[
          'max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-relaxed break-words sm:max-w-[75%]',
          isMine
            ? 'rounded-br-md bg-accent-wash text-neutral-900 ring-1 ring-inset ring-accent/20'
            : 'rounded-bl-md bg-neutral-100 text-neutral-900',
        ].join(' ')}
      >
        {message.text}
      </div>

      <span className="mt-0.5 px-1 text-[10px] tabular-nums text-neutral-400">
        {formatTime(message.ts)}
      </span>
    </div>
  );
}
