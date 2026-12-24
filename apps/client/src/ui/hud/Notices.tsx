import { useGameStore } from '../../store/game-store.js';
import { gameClient } from '../../net/game-client.js';
import { ACCEPT, PLAIN } from '../PlayerActions.js';

/** Boss banner, toast and party invite. */
export function Notices({ nowTick }: { nowTick: number }) {
  const bossBanner = useGameStore((s) => s.bossBanner);
  const toast = useGameStore((s) => s.toast);
  const partyInvite = useGameStore((s) => s.partyInvite);
  const setPartyInvite = useGameStore((s) => s.setPartyInvite);

  return (
    <>
      {bossBanner && bossBanner.expiresAt > nowTick && (
        <div role="alert" className="rounded-lg border-2 border-amber-300 bg-rose-950/95 px-4 py-1.5 text-center text-sm font-black tracking-wide text-amber-200 shadow-[0_0_24px_rgba(244,63,94,0.65)]">
          ⚠ {bossBanner.text}
        </div>
      )}
      <div role="status">
        {toast && (
          <div
            className={`rounded-lg border px-3 py-1 text-center text-xs font-bold shadow-lg ${
              toast.tone === 'error'
                ? 'border-rose-500 bg-rose-950/95 text-rose-200'
                : toast.tone === 'gold'
                  ? 'border-amber-400 bg-amber-950/95 text-amber-200'
                  : 'border-sky-400 bg-slate-900/95 text-sky-200'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>
      {partyInvite && (
        <div role="status" className="pointer-events-auto flex items-center gap-3 rounded-lg border border-sky-400 bg-sky-950/95 px-2.5 py-1.5 text-xs text-sky-100 shadow-lg">
          <span>
            Party invite from <b>{partyInvite.from}</b>
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              className={ACCEPT}
              onClick={() => {
                gameClient.sendIntent({ type: 'party_action', action: 'accept' });
                setPartyInvite(null);
              }}
            >
              Accept
            </button>
            <button type="button" className={PLAIN} onClick={() => setPartyInvite(null)}>
              Decline
            </button>
          </div>
        </div>
      )}
    </>
  );
}
