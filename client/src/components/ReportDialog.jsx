import { useEffect, useState } from 'react';
import Dialog from './Dialog';

const REASONS = [
  { id: 'harassment', label: 'Harassment or bullying' },
  { id: 'sexual', label: 'Sexual or inappropriate content' },
  { id: 'hate', label: 'Hate speech' },
  { id: 'spam', label: 'Spam or advertising' },
  { id: 'threat', label: 'Threats or violence' },
  { id: 'other', label: 'Something else' },
];

/**
 * Report a stranger. Reporting always closes the conversation, because the
 * whole point is to get away from that person immediately.
 */
export default function ReportDialog({ open, strangerId, onClose, onSubmit, busy }) {
  const [reason, setReason] = useState('harassment');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      setReason('harassment');
      setNote('');
    }
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Report ${strangerId || 'this stranger'}`}
      description="Reports are recorded for moderation. Your chat will end right away and messages are not saved anywhere."
      footer={
        <>
          <button type="button" className="btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-accent"
            disabled={busy}
            onClick={() => onSubmit({ reason, note })}
          >
            {busy ? 'Sending…' : 'Report & leave'}
          </button>
        </>
      }
    >
      <fieldset className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <legend className="col-span-full mb-1 text-xs font-medium uppercase tracking-wide text-neutral-400">
          What happened?
        </legend>
        {REASONS.map((item) => (
          <label
            key={item.id}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-[13px] transition ${
              reason === item.id
                ? 'border-accent/40 bg-accent-wash text-neutral-900'
                : 'border-neutral-200 text-neutral-600 hover:border-neutral-300'
            }`}
          >
            <input
              type="radio"
              name="report-reason"
              value={item.id}
              checked={reason === item.id}
              onChange={() => setReason(item.id)}
              className="h-3.5 w-3.5 accent-accent"
            />
            {item.label}
          </label>
        ))}
      </fieldset>

      <label className="mt-4 block text-xs font-medium uppercase tracking-wide text-neutral-400">
        Anything else? (optional)
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value.slice(0, 200))}
          rows={2}
          placeholder="Short description…"
          className="field mt-2 resize-none text-sm normal-case tracking-normal"
        />
      </label>
    </Dialog>
  );
}
