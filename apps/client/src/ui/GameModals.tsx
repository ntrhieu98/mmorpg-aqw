import { useState } from 'react';
import {
  CLASSES,
  COLOR_PRESETS,
  ECONOMY_ITEMS,
  FACTIONS,
  MERGE_RECIPES,
  QUESTS,
  WORLD_MAPS,
  rankForCp,
  repRankForPoints,
  type EnhancementSlot,
  type EnhancementType,
  type ForgePerkId,
  type HeroColors,
} from '@aethelore/shared';
import { useGameStore } from '../store/game-store.js';
import { gameClient } from '../net/game-client.js';

const ENH_TYPES: EnhancementType[] = ['fighter', 'thief', 'wizard', 'lucky', 'healer', 'hybrid'];
const FORGE_PERKS: Array<{ id: ForgePerkId | ''; label: string; desc: string }> = [
  { id: '', label: 'None', desc: 'Standard enhancement' },
  { id: 'emberbrand', label: 'Emberbrand', desc: '25% auto-hit flame burst (3s ICD)' },
  { id: 'aegis_ward', label: 'Aegis Ward', desc: '+25% All-In DR below 50% HP (12s ICD)' },
  { id: 'chrono_spark', label: 'Chrono Spark', desc: 'Skill 5 grants +15% Haste & -15% MP cost' },
  { id: 'vampiric_edge', label: 'Vampiric Edge', desc: 'Crits heal 12% dmg dealt (2s ICD)' },
  { id: 'elysium_flow', label: 'Elysium Flow', desc: 'Skill 3 restores missing MP (6s ICD)' },
  { id: 'penitence', label: 'Penitence', desc: 'Passive +20% All-In DR, -8% Crit' },
];

export function GameModals() {
  const activeModal = useGameStore((s) => s.activeModal);
  const setModal = useGameStore((s) => s.setModal);
  const privateData = useGameStore((s) => s.privateData);
  const mySessionId = useGameStore((s) => s.mySessionId);
  const me = useGameStore((s) => (s.mySessionId ? s.players[s.mySessionId] : undefined));
  const inspectData = useGameStore((s) => s.inspectData);
  const isGuest = useGameStore((s) => s.isGuest);

  const [roomNumInput, setRoomNumInput] = useState('');
  const [invTab, setInvTab] = useState<'bag' | 'bank' | 'shop'>('bag');
  const [forgeTab, setForgeTab] = useState<'merge' | 'enhance'>('merge');
  const [authMode, setAuthMode] = useState<'upgrade' | 'login'>('upgrade');
  const [authUser, setAuthUser] = useState('');
  const [authPass, setAuthPass] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authErr, setAuthErr] = useState<string | null>(null);

  if (!activeModal) return null;

  const close = () => setModal(null);

  const updateColors = (patch: Partial<HeroColors>) => {
    if (!me) return;
    gameClient.sendIntent({
      type: 'update_appearance',
      colors: { ...me.appearance.colors, ...patch },
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={close}
    >
      <div
        data-testid={`modal-${activeModal}`}
        className="max-h-[86vh] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-amber-500/60 bg-slate-950/96 p-5 text-slate-100 shadow-[0_12px_48px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-2.5">
          <h2 className="text-base font-black tracking-wide text-amber-300 uppercase">
            {activeModal === 'world_map' && 'World Map & /join Instancing'}
            {activeModal === 'inventory_bank' && 'Bag, Bank Vault & General Shop'}
            {activeModal === 'classes' && 'Classes (Rank 1–10 · 8 Stat Models)'}
            {activeModal === 'merge_forge' && 'Merge Shop & Forge Enhancements'}
            {activeModal === 'salon' && 'Color Salon & Paper-Doll Customization'}
            {activeModal === 'quests' && 'Quests & Faction Reputations'}
            {activeModal === 'inspect' && `Inspect Hero — ${inspectData?.name ?? ''}`}
            {activeModal === 'account' && 'Account Security & Save Progress'}
          </h2>
          <button
            type="button"
            onClick={close}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-bold text-slate-300 hover:border-amber-400 hover:text-white"
          >
            Esc ✕
          </button>
        </div>

        {/* 1. WORLD MAP */}
        {activeModal === 'world_map' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs">
              <span className="font-bold text-slate-300">Room Number (blank = public auto-overflow, ≥1000 = private):</span>
              <input
                data-testid="room-number-input"
                type="text"
                value={roomNumInput}
                onChange={(e) => setRoomNumInput(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 9999"
                className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-amber-200"
              />
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {Object.values(WORLD_MAPS).map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-700/80 bg-slate-900/80 p-3 hover:border-amber-400/70"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-black text-amber-200">{m.name}</span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        {m.levelRange}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      /join {m.id} · Public Cap: {m.publicCap} · Cells: {Object.keys(m.cells).join(' → ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`travel-${m.id}`}
                    onClick={() => {
                      const target = roomNumInput ? `${m.id}-${roomNumInput}` : m.id;
                      void gameClient.joinZone(target);
                      close();
                    }}
                    className="mt-2.5 rounded-lg bg-amber-500 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-400"
                  >
                    Travel to {m.name}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2. CLASSES */}
        {activeModal === 'classes' && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {Object.values(CLASSES).map((cls) => {
              const data = privateData?.classes[cls.id];
              const unlocked = cls.starter || Boolean(data?.unlocked);
              const cp = data?.classPoints ?? 0;
              const rank = rankForCp(cp);
              const active = privateData?.activeClassId === cls.id;
              return (
                <div
                  key={cls.id}
                  className={`rounded-xl border p-3 ${
                    active ? 'border-amber-400 bg-amber-950/30' : 'border-slate-700/80 bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-black text-amber-200">{cls.name}</span>
                    <span className="rounded bg-sky-950 px-2 py-0.5 text-[10px] font-black text-sky-300">
                      Rank {rank}/10
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {cls.archetype} · {cls.statModel} · {cls.manaModel}
                  </div>
                  <div className="mt-1.5 space-y-0.5 text-[10.5px] text-slate-300">
                    <div>
                      <b className="text-emerald-300">R4:</b> {cls.passiveRank4.name} ({cls.passiveRank4.desc})
                    </div>
                    <div>
                      <b className="text-amber-300">R10:</b> {cls.passiveRank10.name} ({cls.passiveRank10.desc})
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`switch-class-${cls.id}`}
                    disabled={!unlocked || active}
                    onClick={() => gameClient.sendIntent({ type: 'switch_class', classId: cls.id })}
                    className={`mt-2.5 w-full rounded-lg py-1.5 text-xs font-black ${
                      active
                        ? 'bg-emerald-900/70 text-emerald-300'
                        : unlocked
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'cursor-not-allowed bg-slate-800 text-slate-500'
                    }`}
                  >
                    {active ? 'Equipped' : unlocked ? `Switch to ${cls.name}` : 'Unlock via Merge Shop'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* 3. INVENTORY / BANK / SHOP */}
        {activeModal === 'inventory_bank' && privateData && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex gap-1.5">
                {(['bag', 'bank', 'shop'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setInvTab(t)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-black uppercase ${
                      invTab === t ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                    }`}
                  >
                    {t === 'bag'
                      ? `Bag (${privateData.inventory.filter((i) => i.location === 'bag').length}/${privateData.bagCapacity})`
                      : t === 'bank'
                        ? `Bank Vault (${privateData.inventory.filter((i) => i.location === 'bank' && i.storageTag !== 'ARCHIVE_FREE').length}/${privateData.bankCapacity})`
                        : 'General Shop'}
                  </button>
                ))}
              </div>
              <div className="text-xs font-bold">
                <span className="mr-3 text-amber-300">⛃ {privateData.gold.toLocaleString()}g</span>
                <span className="text-fuchsia-300">◆ {privateData.gems.toLocaleString()} Gems</span>
              </div>
            </div>

            {invTab !== 'shop' ? (
              <div className="space-y-1.5">
                {privateData.inventory
                  .filter((i) => i.location === invTab)
                  .map((entry) => {
                    const def = ECONOMY_ITEMS[entry.itemId];
                    const isEquipped = Object.values(privateData.equipped).includes(entry.itemId);
                    const equippable = def && ['weapon', 'armor', 'helm', 'cape', 'pet'].includes(def.category);
                    return (
                      <div
                        key={`${entry.itemId}_${entry.location}`}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-extrabold text-amber-100">{def?.name ?? entry.itemId}</span>
                          {entry.qty > 1 && <span className="ml-1.5 text-amber-300">x{entry.qty}</span>}
                          {entry.storageTag === 'ARCHIVE_FREE' && (
                            <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-black text-amber-300">
                              ARCHIVE_FREE (0 Bank Slots)
                            </span>
                          )}
                          {isEquipped && (
                            <span className="ml-2 rounded bg-emerald-900 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
                              Equipped
                            </span>
                          )}
                        </div>
                        <div className="flex gap-1.5">
                          {invTab === 'bag' && equippable && !isEquipped && (
                            <button
                              type="button"
                              onClick={() => gameClient.sendIntent({ type: 'equip_item', itemId: entry.itemId })}
                              className="rounded bg-amber-500 px-2.5 py-1 text-[10.5px] font-black text-slate-950"
                            >
                              Equip
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              gameClient.sendIntent({
                                type: 'bank_transfer',
                                itemId: entry.itemId,
                                direction: invTab === 'bag' ? 'to_bank' : 'to_bag',
                                qty: entry.qty,
                              })
                            }
                            className="rounded border border-sky-500/60 bg-sky-950/70 px-2.5 py-1 text-[10.5px] font-bold text-sky-200"
                          >
                            {invTab === 'bag' ? 'Store in Bank' : 'Withdraw'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Object.values(ECONOMY_ITEMS)
                  .filter((i) => i.goldPrice > 0 || i.gemPrice > 0)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 text-xs"
                    >
                      <div>
                        <div className="font-extrabold text-amber-100">{item.name}</div>
                        <div className="text-[10.5px] text-slate-400">{item.desc}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => gameClient.sendIntent({ type: 'shop_buy', shopId: 'citadel_general', itemId: item.id })}
                        className="shrink-0 rounded bg-amber-500 px-2.5 py-1 text-[10.5px] font-black text-slate-950 hover:bg-amber-400"
                      >
                        {item.goldPrice > 0 ? `${item.goldPrice}g` : `${item.gemPrice} ◆`}
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* 4. MERGE SHOP & FORGE ENHANCEMENTS */}
        {activeModal === 'merge_forge' && privateData && (
          <div>
            <div className="mb-3 flex gap-1.5">
              <button
                type="button"
                onClick={() => setForgeTab('merge')}
                className={`rounded-lg px-3 py-1.5 text-xs font-black uppercase ${
                  forgeTab === 'merge' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                Merge Shop (Crafting)
              </button>
              <button
                type="button"
                onClick={() => setForgeTab('enhance')}
                className={`rounded-lg px-3 py-1.5 text-xs font-black uppercase ${
                  forgeTab === 'enhance' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                4-Slot Enhancements & Forge Perks
              </button>
            </div>

            {forgeTab === 'merge' ? (
              <div className="space-y-2">
                {Object.values(MERGE_RECIPES).map((rec) => {
                  const outItem = ECONOMY_ITEMS[rec.outputItemId];
                  return (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs"
                    >
                      <div>
                        <div className="font-black text-amber-200">{outItem?.name ?? rec.outputItemId}</div>
                        <div className="text-[11px] text-slate-400">
                          Requires: {rec.goldCost}g ·{' '}
                          {rec.ingredients.map((ing) => `${ECONOMY_ITEMS[ing.itemId]?.name ?? ing.itemId} x${ing.qty}`).join(', ')}
                          {rec.requiredFaction && ` · ${rec.requiredFaction.factionId} Rank ${rec.requiredFaction.rank}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => gameClient.sendIntent({ type: 'merge_craft', recipeId: rec.id })}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 font-black text-slate-950 hover:bg-amber-400"
                      >
                        Merge Craft
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                {(['weapon', 'class', 'helm', 'cape'] as EnhancementSlot[]).map((slot) => {
                  const cur = privateData.enhancements[slot] ?? { type: 'fighter', level: privateData.level, perk: null };
                  return (
                    <div key={slot} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="font-black uppercase text-amber-300">{slot} Slot</span>
                        <span className="text-[11px] text-slate-400">Scales to Hero Lv.{privateData.level}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {ENH_TYPES.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => gameClient.sendIntent({ type: 'enhance_slot', slot, enhType: t, perk: cur.perk ?? null })}
                            className={`rounded px-2 py-1 text-[10.5px] font-bold uppercase ${
                              cur.type === t ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-[11px] font-bold text-fuchsia-300">Forge Perk:</span>
                        <select
                          value={cur.perk ?? ''}
                          onChange={(e) =>
                            gameClient.sendIntent({
                              type: 'enhance_slot',
                              slot,
                              enhType: cur.type,
                              perk: (e.target.value || null) as ForgePerkId | null,
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-amber-100"
                        >
                          {FORGE_PERKS.map((p) => (
                            <option key={p.id || 'none'} value={p.id}>
                              {p.label} — {p.desc}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. COLOR SALON (LIVE HEX SYNC TO ROOM!) */}
        {activeModal === 'salon' && me && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {(['base', 'trim', 'acc', 'hair', 'skin', 'eye'] as const).map((channel) => (
                <label
                  key={channel}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs font-bold"
                >
                  <span className="uppercase text-slate-300">{channel}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] text-amber-200">{me.appearance.colors[channel]}</span>
                    <input
                      data-testid={`salon-color-${channel}`}
                      type="color"
                      value={me.appearance.colors[channel]}
                      onChange={(e) => updateColors({ [channel]: e.target.value })}
                      className="h-7 w-9 cursor-pointer rounded border border-slate-600 bg-transparent"
                    />
                  </div>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`salon-preset-${preset.id}`}
                  onClick={() => updateColors(preset.colors)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold hover:border-amber-400"
                >
                  <span className="h-3 w-3 rounded-full border border-white/40" style={{ background: preset.colors.base }} />
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {(['showHelm', 'showCape', 'showPet'] as const).map((toggle) => (
                <button
                  key={toggle}
                  type="button"
                  onClick={() => gameClient.sendIntent({ type: 'update_appearance', [toggle]: !me.appearance[toggle] })}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                    me.appearance[toggle]
                      ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {toggle.replace('show', '')}: {me.appearance[toggle] ? 'Visible' : 'Hidden'}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  gameClient.sendIntent({
                    type: 'update_appearance',
                    bodyType: me.appearance.bodyType === 'A' ? 'B' : 'A',
                  })
                }
                className="rounded-lg border border-amber-400/60 bg-slate-900 px-3 py-1.5 text-xs font-bold text-amber-200"
              >
                Body Type: {me.appearance.bodyType}
              </button>
            </div>
          </div>
        )}

        {/* 6. QUESTS & REPUTATIONS */}
        {activeModal === 'quests' && privateData && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {Object.values(FACTIONS).map((fac) => {
                const pts = privateData.reputations[fac.id] ?? 0;
                const rk = repRankForPoints(pts);
                return (
                  <div key={fac.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 text-xs">
                    <div className="font-black text-amber-200">{fac.name}</div>
                    <div className="text-[10.5px] text-slate-400">
                      {fac.alignment} · Rank {rk}/10 ({pts.toLocaleString()} Rep)
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2">
              {Object.values(QUESTS).map((q) => {
                const st = privateData.quests[q.id];
                const isActive = st?.status === 'active';
                const canTurnIn = isActive && q.objectives.every((o) => (st.progress[o.targetId] ?? 0) >= o.count);
                return (
                  <div key={q.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs">
                    <div>
                      <div className="font-black text-amber-100">{q.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {q.objectives.map((o) => `${o.label} (${st?.progress[o.targetId] ?? 0}/${o.count})`).join(' · ')}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-emerald-300">
                        Rewards: {q.rewards.gold}g · {q.rewards.xp} XP · {q.rewards.cp} CP
                        {q.rewards.gems ? ` · ${q.rewards.gems} Gems` : ''}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => gameClient.sendIntent({ type: 'quest_accept', questId: q.id })}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 font-black text-slate-950"
                        >
                          Accept
                        </button>
                      )}
                      {canTurnIn && (
                        <button
                          type="button"
                          onClick={() => gameClient.sendIntent({ type: 'quest_turnin', questId: q.id })}
                          className="rounded-lg bg-emerald-400 px-3 py-1.5 font-black text-slate-950"
                        >
                          Turn-In
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 7. INSPECT PLAYER */}
        {activeModal === 'inspect' && inspectData && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div>
                <div className="text-sm font-black text-amber-200">
                  {inspectData.name} · Lv.{inspectData.level}
                </div>
                <div className="text-slate-400">
                  {CLASSES[inspectData.classId]?.name ?? inspectData.classId} (Rank {inspectData.classRank})
                </div>
              </div>
              {inspectData.sessionId !== mySessionId && (
                <button
                  type="button"
                  onClick={() => {
                    gameClient.sendIntent({ type: 'party_action', action: 'invite', targetName: inspectData.name });
                    close();
                  }}
                  className="rounded-lg bg-sky-500 px-3 py-1.5 font-black text-slate-950"
                >
                  Invite to Party
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-900 p-2">Max HP: <b>{inspectData.derivedStats.maxHp}</b></div>
              <div className="rounded-lg bg-slate-900 p-2">AP / SP: <b>{inspectData.derivedStats.attackPower}/{inspectData.derivedStats.spellPower}</b></div>
              <div className="rounded-lg bg-slate-900 p-2">Crit: <b>{(inspectData.derivedStats.critChance * 100).toFixed(1)}%</b></div>
              <div className="rounded-lg bg-slate-900 p-2">Haste / DR: <b>{(inspectData.derivedStats.haste * 100).toFixed(0)}% / {(inspectData.derivedStats.allInDr * 100).toFixed(0)}%</b></div>
            </div>
          </div>
        )}

        {/* 8. ACCOUNT UPGRADE / LOGIN */}
        {activeModal === 'account' && (
          <div className="space-y-3 text-xs">
            <div className="flex gap-2">
              {isGuest && (
                <button
                  type="button"
                  onClick={() => setAuthMode('upgrade')}
                  className={`rounded-lg px-3 py-1.5 font-black ${
                    authMode === 'upgrade' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                  }`}
                >
                  Upgrade Guest (Keep Progress)
                </button>
              )}
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`rounded-lg px-3 py-1.5 font-black ${
                  authMode === 'login' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                Sign In Existing Account
              </button>
            </div>
            <form
              className="space-y-2.5"
              onSubmit={async (e) => {
                e.preventDefault();
                setAuthErr(null);
                try {
                  if (authMode === 'upgrade' && isGuest) {
                    await gameClient.upgradeGuest(authUser, authPass, authEmail);
                  } else {
                    await gameClient.login(authUser, authPass);
                  }
                  close();
                } catch (err) {
                  setAuthErr(err instanceof Error ? err.message : 'Auth failed');
                }
              }}
            >
              <input
                type="text"
                required
                placeholder="Username (letters/numbers/_)"
                value={authUser}
                onChange={(e) => setAuthUser(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
              />
              <input
                type="password"
                required
                placeholder="Password (min 6 chars)"
                value={authPass}
                onChange={(e) => setAuthPass(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
              />
              {authMode === 'upgrade' && isGuest && (
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                />
              )}
              {authErr && <div className="font-bold text-rose-400">{authErr}</div>}
              <button
                type="submit"
                className="w-full rounded-lg bg-amber-500 py-2 font-black text-slate-950 hover:bg-amber-400"
              >
                {authMode === 'upgrade' && isGuest ? 'Save Hero Permanently' : 'Sign In'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
