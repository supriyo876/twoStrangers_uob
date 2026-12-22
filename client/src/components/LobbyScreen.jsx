import { MessageCircle, Shuffle, Users } from 'lucide-react';

/**
 * Step 2 — inside the site, not yet chatting.
 */
export default function LobbyScreen({ myId, presence, onFind, busy }) {
  return (
    <div className="mx-auto my-auto flex w-full max-w-md flex-col justify-center py-10 text-center">
      <div className="animate-fade-up">
        <span className="pill">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          You are {myId}
        </span>

        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">
          Ready when you are
        </h1>
        <p className="mt-2 text-[15px] text-neutral-500">
          Press the button and we&apos;ll pair you with another UOB student.
        </p>
      </div>

      <button
        type="button"
        onClick={onFind}
        disabled={busy}
        className="btn-accent mt-7 w-full py-3 text-base animate-fade-up"
      >
        <Shuffle size={17} />
        Find a Stranger
      </button>

      <div className="mt-6 grid grid-cols-3 gap-2 animate-fade-up">
        <Stat icon={<Users size={14} />} value={presence.online} label="online" />
        <Stat icon={<MessageCircle size={14} />} value={presence.chatting} label="chatting" />
        <Stat icon={<Shuffle size={14} />} value={presence.waiting} label="waiting" />
      </div>

      <div className="mt-8 rounded-3xl border border-neutral-200 p-5 text-left animate-fade-up">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-neutral-400">
          How it works
        </p>
        <ol className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-neutral-600">
          <li className="flex gap-2.5">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[10px] font-semibold text-neutral-500">
              1
            </span>
            You are matched with a random student — never someone you chose.
          </li>
          <li className="flex gap-2.5">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[10px] font-semibold text-neutral-500">
              2
            </span>
            Chat anonymously as {myId || 'a stranger'}. Real names are never shown.
          </li>
          <li className="flex gap-2.5">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[10px] font-semibold text-neutral-500">
              3
            </span>
            Skip, end, block or report at any moment. Messages disappear with the chat.
          </li>
        </ol>
      </div>
    </div>
  );
}

function Stat({ icon, value, label }) {
  return (
    <div className="rounded-2xl border border-neutral-200 px-2 py-3">
      <div className="flex items-center justify-center gap-1.5 text-neutral-400">{icon}</div>
      <p className="mt-1 text-lg font-semibold tabular-nums text-neutral-900">{value ?? 0}</p>
      <p className="text-[11px] text-neutral-400">{label}</p>
    </div>
  );
}
