import { useGameStore } from '../../store/game-store.js';
import { gameClient } from '../../net/game-client.js';
import { PLAIN } from '../PlayerActions.js';
import { Bar } from './Bar.js';

export function PartyPanel() {
  const players = useGameStore((s) => s.players);
  const mySessionId = useGameStore((s) => s.mySessionId);
  const partyId = mySessionId ? players[mySessionId]?.partyId : '';
  // The server gives the inviter a party id on the first invite, so this also covers a party of one
  if (!partyId) return null;
  const mates = Object.values(players).filter((p) => p.partyId === partyId && p.sessionId !== mySessionId);

  return (
    <section aria-label="Party" className="hud-panel pointer-events-auto w-[200px] border-sky-400/60 p-2 text-xs">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="hud-title text-sm font-bold text-sky-200">Party</h2>
        <button type="button" className={PLAIN} onClick={() => gameClient.sendIntent({ type: 'party_action', action: 'leave' })}>
          Leave party
        </button>
      </div>
      {mates.length === 0 && <p className="text-slate-300">No teammates here yet.</p>}
      <ul className="space-y-1">
        {mates.map((p) => (
          <li key={p.sessionId}>
            <div className="flex justify-between gap-2 font-bold text-slate-100">
              <span className="truncate">{p.name}</span>
              <span className="shrink-0 text-slate-300">Lv.{p.level}</span>
            </div>
            <Bar label={`${p.name} HP`} value={p.hp} max={p.maxHp} fill="from-rose-800 to-rose-500" className="h-1.5" />
          </li>
        ))}
      </ul>
    </section>
  );
}
