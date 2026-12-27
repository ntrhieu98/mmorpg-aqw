import { useGameStore } from '../../store/game-store.js';
import { gameClient } from '../../net/game-client.js';
import { ACCEPT, PLAIN } from '../PlayerActions.js';
import { ItemIcon } from '../item-icons/ItemIcon.js';

export function DropQueue({ className }: { className: string }) {
  const drops = useGameStore((s) => s.privateData?.pendingDrops);

  return (
    <div className={`flex max-h-32 w-[265px] max-w-full flex-col gap-1.5 self-end overflow-y-auto min-[960px]:max-h-none min-[960px]:justify-self-end ${className}`}>
      {drops?.slice(0, 4).map((drop) => (
        <div key={drop.dropId} data-testid="drop-card" className="hud-panel hud-pop pointer-events-auto flex w-full shrink-0 items-center justify-between gap-2 px-2 py-1.5 text-xs">
          <ItemIcon itemId={drop.itemId} size={38} />
          <div className="min-w-0 flex-1">
            <div className="break-words font-extrabold text-amber-200">
              {drop.name} {drop.qty > 1 ? `x${drop.qty}` : ''}
            </div>
            <div className="font-bold text-fuchsia-300 uppercase">{drop.rarity} Drop</div>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              data-testid="drop-accept"
              onClick={() => gameClient.sendIntent({ type: 'drop_decision', dropId: drop.dropId, action: 'accept' })}
              className={ACCEPT}
            >
              Accept
            </button>
            <button
              type="button"
              aria-label={`Discard ${drop.name}`}
              onClick={() => gameClient.sendIntent({ type: 'drop_decision', dropId: drop.dropId, action: 'reject' })}
              className={PLAIN}
            >
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
