import { useState } from 'react';
import { ArrowRight, ShieldCheck, Lock, UserX } from 'lucide-react';

/**
 * Step 1 — the university gate.
 * A self-declaration check only: it keeps the room feeling right for UOB
 * students, it is not proof of enrolment.
 */
export default function WelcomeScreen({ onSubmit, busy, error }) {
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);

  const submit = (event) => {
    event.preventDefault();
    setTouched(true);
    if (!name.trim()) return;
    onSubmit(name);
  };

  return (
    <div className="mx-auto my-auto flex w-full max-w-md flex-col justify-center py-10">
      <div className="animate-fade-up text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500">
          University of Brahmanbaria
        </span>

        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-900 sm:text-4xl">
          UOB Strangers
        </h1>
        <p className="mt-2 text-[15px] text-neutral-500">
          Meet someone from your university.
        </p>
      </div>

      <form onSubmit={submit} className="mt-8 animate-fade-up">
        <label htmlFor="university" className="block text-sm font-medium text-neutral-700">
          Your university name
        </label>
        <p className="mt-1 text-xs text-neutral-400">
          Type <span className="font-medium text-neutral-500">UOB</span> or{' '}
          <span className="font-medium text-neutral-500">University of Brahmanbaria</span> to
          continue.
        </p>

        <input
          id="university"
          name="university"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck="false"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. UOB"
          disabled={busy}
          aria-invalid={Boolean(error)}
          className={`field mt-3 ${error ? 'border-red-300 focus:border-red-400 focus:ring-red-100' : ''}`}
        />

        {error ? (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        ) : touched && !name.trim() ? (
          <p className="mt-2 text-sm text-neutral-400">Please enter your university name.</p>
        ) : null}

        <button type="submit" className="btn-accent mt-4 w-full" disabled={busy || !name.trim()}>
          {busy ? 'Checking…' : 'Continue'}
          {!busy ? <ArrowRight size={16} /> : null}
        </button>
      </form>

      <ul className="mt-8 grid animate-fade-up gap-2.5 text-[13px] text-neutral-500">
        <li className="flex items-center gap-2.5">
          <UserX size={15} className="shrink-0 text-neutral-400" />
          No account, no name, no profile.
        </li>
        <li className="flex items-center gap-2.5">
          <Lock size={15} className="shrink-0 text-neutral-400" />
          Messages are never stored.
        </li>
        <li className="flex items-center gap-2.5">
          <ShieldCheck size={15} className="shrink-0 text-neutral-400" />
          Report or block anyone, instantly.
        </li>
      </ul>

      <p className="mt-6 text-center text-[11px] leading-relaxed text-neutral-400">
        This is a self-declaration check, not verified proof of enrolment.
      </p>
    </div>
  );
}
