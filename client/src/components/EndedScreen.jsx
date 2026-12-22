import { MessageSquareOff, Shuffle } from 'lucide-react';

export default function EndedScreen({ reason, myId, onSearchAgain, busy }) {
  return (
    <div className="mx-auto my-auto flex w-full max-w-md flex-col justify-center py-16 text-center">
      <div className="animate-fade-up">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-400">
          <MessageSquareOff size={18} />
        </span>

        <h2 className="mt-5 text-xl font-semibold tracking-tight text-neutral-900">Chat ended</h2>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-neutral-500">
          {reason || 'This conversation has closed.'}
        </p>
        <p className="mt-1 text-xs text-neutral-400">Nothing from the chat was saved.</p>

        <button
          type="button"
          onClick={onSearchAgain}
          disabled={busy}
          className="btn-accent mt-7 w-full py-3 text-base"
        >
          <Shuffle size={17} />
          Find Another
        </button>

        <p className="mt-4 text-[11px] text-neutral-400">You are still {myId}</p>
      </div>
    </div>
  );
}
