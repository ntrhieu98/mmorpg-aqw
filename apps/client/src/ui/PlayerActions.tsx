import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { REPORT_NOTE_MAX, REPORT_REASONS, REPORT_RETENTION_DAYS, type ReportReason } from '@aethelore/shared';
import { useGameStore, type PlayerRef } from '../store/game-store.js';
import { gameClient } from '../net/game-client.js';

const BTN = 'rounded px-2 py-1 text-xs font-black disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500';
export const PRIMARY = `${BTN} bg-amber-500 text-slate-950 hover:bg-amber-400`;
export const ACCEPT = `${BTN} bg-emerald-500 text-slate-950 hover:bg-emerald-400`;
export const PLAIN = `${BTN} bg-slate-700 text-slate-100 hover:bg-slate-600`;
const DANGER = `${BTN} bg-rose-700 text-white hover:bg-rose-600`;

const REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam or advertising',
  harassment: 'Harassment or abuse',
  cheating: 'Cheating or botting',
  offensive_name: 'Offensive name',
  other: 'Something else',
};

export function ConfirmButton({ label, warning, onConfirm }: { label: string; warning?: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <>
      <button
        type="button"
        className={armed ? DANGER : PLAIN}
        onClick={() => {
          setArmed(!armed);
          if (armed) onConfirm();
        }}
      >
        {armed ? `Confirm: ${label}` : label}
      </button>
      {armed && (
        <button type="button" className={PLAIN} onClick={() => setArmed(false)}>
          Keep
        </button>
      )}
      {armed && warning && (
        <span role="status" className="w-full text-xs font-bold text-rose-300">
          {warning}
        </span>
      )}
    </>
  );
}

/** A native modal dialog: top layer (never clipped), focus trap, Escape and focus return come from the browser. */
export function Popup({
  label,
  className,
  style,
  onClose,
  children,
}: {
  label: string;
  className: string;
  style?: CSSProperties;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
    // Capture on window: the game must not see any key, even when focus fell back to the body
    const swallow = (e: KeyboardEvent) => e.stopPropagation();
    window.addEventListener('keydown', swallow, true);
    return () => window.removeEventListener('keydown', swallow, true);
  }, []);

  const close = () => ref.current?.close();

  return (
    <dialog
      ref={ref}
      aria-label={label}
      style={style}
      onClose={onClose}
      // Both press and release outside, so dragging a text selection out does not discard the form
      onPointerDown={(e) => (pressedOutside.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (!pressedOutside.current || e.target !== e.currentTarget) return;
        close();
        // A mouse dismissal must not leave focus on the opener, where Tab would not reach the game
        (document.activeElement as HTMLElement | null)?.blur();
      }}
      className={`pointer-events-auto rounded-xl border-2 border-amber-500/60 bg-slate-950 p-0 text-xs text-slate-100 shadow-2xl ${className}`}
    >
      <div className="p-3">{children(close)}</div>
    </dialog>
  );
}

/** Block or Unblock, and Report. */
export function BlockButtons({
  player,
  onBlockChange,
  onReport,
}: {
  player: PlayerRef;
  onBlockChange?: () => void;
  onReport?: () => void;
}) {
  const blocked = useGameStore((s) => s.social?.blocked.some((p) => p.characterId === player.characterId));
  const setReportTarget = useGameStore((s) => s.setReportTarget);
  const send = (type: 'block_player' | 'unblock_player') => {
    gameClient.sendIntent({ type, characterId: player.characterId });
    onBlockChange?.();
  };

  return (
    <>
      {blocked ? (
        <button type="button" className={PLAIN} onClick={() => send('unblock_player')}>
          Unblock
        </button>
      ) : (
        <ConfirmButton key={player.characterId} label="Block" warning="Blocking also ends your friendship." onConfirm={() => send('block_player')} />
      )}
      <button
        type="button"
        className={PLAIN}
        onClick={() => {
          onReport?.();
          setReportTarget({ characterId: player.characterId, name: player.name });
        }}
      >
        Report
      </button>
    </>
  );
}

function ReportForm({ target, close }: { target: PlayerRef; close: () => void }) {
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [note, setNote] = useState('');
  return (
    <form
      className="space-y-3 p-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!reason) return;
        gameClient.sendIntent({ type: 'report_player', characterId: target.characterId, reason, note: note.trim() });
        close();
      }}
    >
      <h2 className="text-base font-black tracking-wide text-amber-300 uppercase">Report {target.name}</h2>
      <label className="flex flex-col gap-1 font-bold text-slate-300">
        Reason
        <select
          id="report-reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value as ReportReason)}
          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-amber-100 focus:border-amber-400 focus:outline-none"
        >
          <option value="" disabled>
            Choose a reason
          </option>
          {REPORT_REASONS.map((r) => (
            <option key={r} value={r}>
              {REASON_LABELS[r]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 font-bold text-slate-300">
        Note (optional)
        <textarea
          id="report-note"
          rows={4}
          maxLength={REPORT_NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="resize-none rounded border border-slate-700 bg-slate-950 px-2 py-1 font-normal text-amber-100 focus:border-amber-400 focus:outline-none"
        />
        <span className="self-end text-xs font-normal text-slate-400">
          {note.length}/{REPORT_NOTE_MAX}
        </span>
      </label>
      <p className="text-slate-400">
        Recent messages you received from this player, whispers included, are attached to the report and kept for {REPORT_RETENTION_DAYS} days.
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" className={PLAIN} onClick={close}>
          Cancel
        </button>
        <button type="submit" disabled={!reason} className={PRIMARY}>
          Send
        </button>
      </div>
    </form>
  );
}

export function ReportModal() {
  const target = useGameStore((s) => s.reportTarget);
  const setReportTarget = useGameStore((s) => s.setReportTarget);
  if (!target) return null;
  return (
    <Popup
      key={target.characterId}
      label={`Report ${target.name}`}
      className="m-auto w-[min(420px,92vw)] backdrop:bg-black/65 backdrop:backdrop-blur-sm"
      onClose={() => setReportTarget(null)}
    >
      {(close) => <ReportForm target={target} close={close} />}
    </Popup>
  );
}
