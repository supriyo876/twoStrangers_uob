import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';

export default function SearchingScreen({ onCancel, presence }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="mx-auto my-auto flex w-full max-w-md flex-col justify-center py-16 text-center">
      <div className="animate-fade-up">
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-accent/10" />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-neutral-200 bg-white">
            <Search size={20} className="text-accent" />
          </span>
        </div>

        <h2 className="mt-6 text-xl font-semibold tracking-tight text-neutral-900">
          Looking for a stranger…
        </h2>
        <p className="mt-2 text-sm text-neutral-500">
          Waiting for another UOB student to join. {presence.waiting > 1 ? 'Others are waiting too.' : ''}
        </p>
        <p className="mt-1 text-xs tabular-nums text-neutral-400">{seconds}s</p>

        <button type="button" onClick={onCancel} className="btn-quiet mt-7">
          <X size={15} />
          Cancel
        </button>
      </div>
    </div>
  );
}
