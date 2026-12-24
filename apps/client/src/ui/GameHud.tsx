import { useEffect, useState } from 'react';
import { CLASSES, ECONOMY_ITEMS, QUESTS, RANK_CP, WORLD_MAPS, rankForCp } from '@aethelore/shared';
import { useGameStore, type ModalId, type SyncedAura } from '../store/game-store.js';
import { gameClient } from '../net/game-client.js';
import { SkillIcon } from './SkillIcons.js';

function AuraBadge({ aura, nowMs }: { aura: SyncedAura; nowMs: number }) {
  const remSec = Math.max(0, (aura.expiresAt - nowMs) / 1000);
  const colorMap: Record<string, string> = {
    BUFF: 'border-emerald-400/80 bg-emerald-950/90 text-emerald-200',
    HOT: 'border-teal-400/80 bg-teal-950/90 text-teal-200',
    DEBUFF: 'border-amber-400/80 bg-amber-950/90 text-amber-200',
    DOT: 'border-purple-400/80 bg-purple-950/90 text-purple-200',
    TAUNT: 'border-rose-400/90 bg-rose-950/90 text-rose-200',
    STUN: 'border-yellow-300/90 bg-yellow-950/90 text-yellow-200',
  };
  const cls = colorMap[aura.kind] ?? 'border-slate-500 bg-slate-900 text-slate-200';
  return (
    <div
      title={`${aura.name} (${aura.kind}${aura.stacks > 1 ? ` x${aura.stacks}` : ''}) — ${remSec.toFixed(1)}s`}
      className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold shadow ${cls}`}
    >
      <span>{aura.name.slice(0, 14)}</span>
      {aura.stacks > 1 && <span className="rounded bg-black/50 px-1 text-amber-300">x{aura.stacks}</span>}
      <span className="font-mono text-[9px] opacity-85">{remSec.toFixed(0)}s</span>
    </div>
  );
}

export function GameHud({ onOpenPreview }: { onOpenPreview: () => void }) {
  const mySessionId = useGameStore((s) => s.mySessionId);
  const players = useGameStore((s) => s.players);
  const monsters = useGameStore((s) => s.monsters);
  const privateData = useGameStore((s) => s.privateData);
  const mapId = useGameStore((s) => s.mapId);
  const instanceKey = useGameStore((s) => s.instanceKey);
  const isPrivate = useGameStore((s) => s.isPrivate);
  const cellId = useGameStore((s) => s.cellId);
  const chatLog = useGameStore((s) => s.chatLog);
  const bossBanner = useGameStore((s) => s.bossBanner);
  const partyInvite = useGameStore((s) => s.partyInvite);
  const toast = useGameStore((s) => s.toast);
  const isGuest = useGameStore((s) => s.isGuest);
  const username = useGameStore((s) => s.username);
  const fps = useGameStore((s) => s.fps);
  const showPerfOverlay = useGameStore((s) => s.showPerfOverlay);
  const perfStats = useGameStore((s) => s.perfStats);
  const togglePerfOverlay = useGameStore((s) => s.togglePerfOverlay);
  const clockOffset = useGameStore((s) => s.serverClockOffsetMs);
  const setModal = useGameStore((s) => s.setModal);

  const [chatText, setChatText] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'zone' | 'party' | 'whisper'>('all');
  const [hoveredSkill, setHoveredSkill] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Lightweight 4 Hz UI timer ONLY for aura/cooldown countdown badges
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const serverNow = nowTick + clockOffset;
  const me = mySessionId ? players[mySessionId] : undefined;
  const target = me?.targetId ? monsters[me.targetId] : undefined;
  const activeClass = CLASSES[privateData?.activeClassId ?? me?.classId ?? 'vanguard'] ?? CLASSES.vanguard!;
  const classCp = privateData?.classes[activeClass.id]?.classPoints ?? 0;
  const classRank = rankForCp(classCp);
  const mapDef = WORLD_MAPS[mapId];
  const cellDef = mapDef?.cells[cellId];

  const potionCount =
    privateData?.inventory.find((i) => i.itemId === 'potion_crimson_tonic' && i.location === 'bag')?.qty ?? 0;

  const activeQuests = Object.entries(privateData?.quests ?? {}).filter(([, q]) => q.status === 'active');
  const pendingDrops = privateData?.pendingDrops ?? [];

  const filteredChat = chatLog.filter((c) => {
    if (chatFilter === 'all') return true;
    return c.channel === chatFilter || c.channel === 'system';
  });

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = chatText.trim();
    if (!txt) return;
    gameClient.sendIntent({
      type: 'chat_send',
      channel: chatFilter === 'all' ? 'zone' : chatFilter,
      text: txt,
    });
    setChatText('');
  };

  const navItems: Array<{ id: ModalId; label: string; keyHint: string }> = [
    { id: 'world_map', label: 'Map', keyHint: 'M' },
    { id: 'classes', label: 'Class', keyHint: '' },
    { id: 'inventory_bank', label: 'Bag/Bank', keyHint: 'I' },
    { id: 'merge_forge', label: 'Forge', keyHint: '' },
    { id: 'salon', label: 'Salon', keyHint: '' },
    { id: 'quests', label: 'Quests', keyHint: '' },
  ];

  const hpPct = me ? Math.max(0, Math.min(100, (me.hp / Math.max(1, me.maxHp)) * 100)) : 100;
  const mpPct = me ? Math.max(0, Math.min(100, (me.mp / Math.max(1, me.maxMp)) * 100)) : 100;
  const xpPct = privateData ? Math.max(0, Math.min(100, (privateData.xp / Math.max(1, privateData.xpNext)) * 100)) : 0;
  const curRankFloor = RANK_CP[Math.max(0, classRank - 1)] ?? 0;
  const nextRankCeil = RANK_CP[Math.min(RANK_CP.length - 1, classRank)] ?? curRankFloor + 1;
  const cpPct = classRank >= 10 ? 100 : Math.max(0, Math.min(100, ((classCp - curRankFloor) / Math.max(1, nextRankCeil - curRankFloor)) * 100));
  const isDreadlord = Boolean(
    me?.appearance.armorId.includes('dreadlord') ||
      me?.appearance.weaponId.includes('dreadlord') ||
      me?.appearance.capeId?.includes('dreadlord'),
  );
  const isArcanist = Boolean(
    !isDreadlord &&
      (me?.appearance.armorId.includes('arcanist') ||
        me?.appearance.weaponId.includes('arcanist') ||
        me?.appearance.helmId?.includes('arcanist')),
  );
  const portraitSrc = isDreadlord
    ? '/assets/heroes/dreadlord_portrait.webp'
    : isArcanist
      ? '/assets/heroes/arcanist_portrait.webp'
      : '/assets/heroes/vanguard_portrait.webp';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 pb-5 select-none">
      {/* TOP ROW: Hero Frame (Left) | Target Frame (Center) | Zone & Nav (Right) */}
      <div className="flex items-start justify-between gap-3">
        {/* TOP-LEFT: Ornate Gothic-Gold Portrait Frame with real painted Hero Bust */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 rounded-xl border-2 border-amber-400/80 bg-gradient-to-b from-[#231b2e]/95 to-[#120d1a]/95 px-2.5 py-2 shadow-[0_6px_26px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,224,130,0.35)] backdrop-blur-md">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 border-amber-400 bg-slate-900 shadow-[inset_0_0_12px_rgba(0,0,0,0.75)]">
              <img src={portraitSrc} alt={activeClass.name} className="h-full w-full object-cover" />
              <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 font-mono text-[9px] font-black text-amber-300 ring-1 ring-amber-400/60">
                {me?.level ?? privateData?.level ?? 1}
              </span>
            </div>
            <div className="min-w-[205px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span data-testid="hero-name" className="text-sm font-extrabold tracking-wide text-amber-200">
                    {me?.name ?? privateData?.name ?? 'Hero'}
                  </span>
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                    Lv.{me?.level ?? privateData?.level ?? 1}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setModal('account')}
                  className="rounded border border-slate-600 bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-amber-400"
                >
                  {isGuest ? 'Guest · Save' : username}
                </button>
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[11px] font-semibold text-slate-300">
                <span>
                  {activeClass.name} <span className="text-sky-300">Rank {classRank}</span>
                </span>
                {me?.inCombat && <span className="animate-pulse text-[10px] font-black text-rose-400">⚔ COMBAT</span>}
              </div>

              {/* HP Bar */}
              <div className="relative mt-1.5 h-3.5 w-full overflow-hidden rounded border border-slate-800 bg-slate-900">
                <div className="h-full bg-gradient-to-r from-rose-700 to-rose-500 transition-all duration-150" style={{ width: `${hpPct}%` }} />
                <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-black text-white drop-shadow">
                  HP {me?.hp ?? 0} / {me?.maxHp ?? 0}
                </span>
              </div>

              {/* MP Bar */}
              <div className="relative mt-1 h-3 w-full overflow-hidden rounded border border-slate-800 bg-slate-900">
                <div className="h-full bg-gradient-to-r from-sky-700 to-cyan-400 transition-all duration-150" style={{ width: `${mpPct}%` }} />
                <span className="absolute inset-0 flex items-center justify-center font-mono text-[9.5px] font-black text-white drop-shadow">
                  MP {me?.mp ?? 0} / {me?.maxMp ?? 100}
                </span>
              </div>

              {/* Gold & Gems */}
              <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold">
                <span className="text-amber-300" data-testid="hero-gold">
                  ⛃ {(privateData?.gold ?? 0).toLocaleString()}g
                </span>
                <span className="text-fuchsia-300" data-testid="hero-gems">
                  ◆ {(privateData?.gems ?? 0).toLocaleString()} Gems
                </span>
                <span className="text-[10px] text-slate-400">
                  XP {privateData?.xp ?? 0}/{privateData?.xpNext ?? 120}
                </span>
              </div>
            </div>
          </div>

          {/* Self Active Auras */}
          {me && me.auras.length > 0 && (
            <div className="flex max-w-[300px] flex-wrap gap-1">
              {me.auras.map((a) => (
                <AuraBadge key={`${a.id}_${a.kind}`} aura={a} nowMs={serverNow} />
              ))}
            </div>
          )}
        </div>

        {/* TOP-CENTER: Selected Target Frame + Boss Phase Banner */}
        <div className="flex flex-col items-center gap-2">
          {target && !target.dead && (
            <div
              data-testid="target-frame"
              className="pointer-events-auto min-w-[290px] rounded-xl border border-rose-500/70 bg-slate-950/90 px-3.5 py-2 shadow-[0_6px_24px_rgba(0,0,0,0.7)] backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-rose-200">{target.name}</span>
                <div className="flex items-center gap-1.5">
                  {target.isRaidBoss && (
                    <span className="rounded bg-fuchsia-600/80 px-1.5 py-0.5 text-[10px] font-black text-white">
                      PHASE {target.phase}
                    </span>
                  )}
                  <span className="rounded bg-rose-950 px-1.5 py-0.5 text-[10px] font-black text-rose-300">
                    Lv.{target.level}
                  </span>
                </div>
              </div>
              <div className="relative mt-1.5 h-4 w-full overflow-hidden rounded border border-rose-950 bg-slate-900">
                <div
                  className="h-full bg-gradient-to-r from-red-700 via-rose-500 to-pink-500 transition-all duration-100"
                  style={{ width: `${Math.max(0, Math.min(100, (target.hp / Math.max(1, target.maxHp)) * 100))}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center font-mono text-[10.5px] font-black text-white drop-shadow">
                  {target.hp.toLocaleString()} / {target.maxHp.toLocaleString()}
                </span>
              </div>
              {target.auras.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {target.auras.map((a) => (
                    <AuraBadge key={`${a.id}_${a.kind}`} aura={a} nowMs={serverNow} />
                  ))}
                </div>
              )}
            </div>
          )}

          {bossBanner && bossBanner.expiresAt > nowTick && (
            <div className="rounded-lg border-2 border-amber-300 bg-rose-950/95 px-4 py-1.5 text-xs font-black tracking-wide text-amber-200 shadow-[0_0_24px_rgba(244,63,94,0.65)]">
              ⚠ {bossBanner.text}
            </div>
          )}

          {toast && (
            <div
              className={`rounded-lg border px-3 py-1 text-xs font-bold shadow-lg ${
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

        {/* TOP-RIGHT: Zone Badge + Quick Nav Dock + Mini Quest Tracker */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex flex-col items-end rounded-xl border border-slate-700/80 bg-slate-950/88 px-3 py-2 shadow-lg backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span data-testid="zone-label" className="text-xs font-extrabold text-amber-200">
                {mapDef?.name ?? mapId} · {cellDef?.title ?? cellId}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  isPrivate ? 'bg-fuchsia-950 text-fuchsia-300' : 'bg-emerald-950 text-emerald-300'
                }`}
              >
                /{instanceKey}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-3 text-[10px] font-semibold text-slate-400">
              <span data-testid="cell-player-count">👥 {Object.keys(players).length} in cell</span>
              <button
                type="button"
                title="Toggle Performance & Asset Cache Profiler (F3)"
                onClick={togglePerfOverlay}
                className="font-mono text-emerald-300 hover:text-amber-300"
              >
                ⚡ {fps} FPS · {perfStats.drawCalls} DC
              </button>
              <button
                type="button"
                onClick={onOpenPreview}
                className="text-sky-400 underline hover:text-sky-300"
              >
                Visual Sandbox
              </button>
            </div>
            {showPerfOverlay && (
              <div className="mt-1.5 grid w-full grid-cols-2 gap-x-3 gap-y-0.5 rounded-lg border border-emerald-500/40 bg-slate-900/95 px-2.5 py-1.5 font-mono text-[10px] text-emerald-200">
                <span>Frame p50/p95: {perfStats.frameMsP50}/{perfStats.frameMsP95}ms</span>
                <span>Draw Calls: {perfStats.drawCalls}</span>
                <span>VRAM Est: {perfStats.vramMb} MB</span>
                <span>Spine Rigs: {perfStats.renderedRigs}</span>
                <span>IDB Cache Hits: {perfStats.idbHits}</span>
                <span>HTTP Fetches: {perfStats.httpFetches}</span>
                <span className="col-span-2 text-slate-400">Manifest Hash: {perfStats.buildHash}</span>
              </div>
            )}
            <div className="mt-2 flex flex-wrap justify-end gap-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-${item.id}`}
                  onClick={() => setModal(item.id)}
                  className="rounded-md border border-amber-500/40 bg-slate-900/90 px-2 py-1 text-[11px] font-bold text-amber-100 transition hover:border-amber-400 hover:bg-amber-950/60"
                >
                  {item.label}
                  {item.keyHint && <span className="ml-1 text-[9px] text-amber-400/80">[{item.keyHint}]</span>}
                </button>
              ))}
            </div>
          </div>

          {/* Floating Quest Tracker */}
          {activeQuests.length > 0 && (
            <div className="w-[240px] rounded-xl border border-amber-500/40 bg-slate-950/82 p-2.5 text-xs shadow-lg backdrop-blur-md">
              <div className="mb-1 text-[10px] font-black tracking-wider text-amber-300 uppercase">Active Quests</div>
              {activeQuests.map(([qid, qState]) => {
                const def = QUESTS[qid];
                if (!def) return null;
                const done = def.objectives.every((o) => (qState.progress[o.targetId] ?? 0) >= o.count);
                return (
                  <div key={qid} className="mb-1.5 last:mb-0">
                    <div className="flex items-center justify-between font-bold text-slate-100">
                      <span>{def.name}</span>
                      {done && (
                        <button
                          type="button"
                          onClick={() => gameClient.sendIntent({ type: 'quest_turnin', questId: qid })}
                          className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                        >
                          Turn-In!
                        </button>
                      )}
                    </div>
                    {def.objectives.map((obj) => {
                      const cur = qState.progress[obj.targetId] ?? 0;
                      return (
                        <div key={obj.targetId} className="text-[10.5px] text-slate-300">
                          • {obj.label}:{' '}
                          <span className={cur >= obj.count ? 'font-bold text-emerald-400' : 'text-amber-200'}>
                            {cur}/{obj.count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM ROW: Chat Box (Left) | Skill Bar 1-6 (Center) | Drop Queue Bar (Right) */}
      <div className="flex items-end justify-between gap-3">
        {/* BOTTOM-LEFT: Chat & Party Invite */}
        <div className="pointer-events-auto flex w-[310px] flex-col gap-1.5">
          {partyInvite && (
            <div className="flex items-center justify-between rounded-lg border border-sky-400 bg-sky-950/95 px-2.5 py-1.5 text-xs text-sky-100 shadow-lg">
              <span>
                Party invite from <b>{partyInvite.from}</b>
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    gameClient.sendIntent({ type: 'party_action', action: 'accept' });
                    useGameStore.getState().setPartyInvite(null);
                  }}
                  className="rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-slate-950"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => useGameStore.getState().setPartyInvite(null)}
                  className="rounded bg-slate-700 px-2 py-0.5 text-[10px] font-bold"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-700/80 bg-slate-950/85 p-2 shadow-xl backdrop-blur-md">
            <div className="mb-1 flex items-center gap-1">
              {(['all', 'zone', 'party', 'whisper'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setChatFilter(tab)}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    chatFilter === tab ? 'bg-amber-500/30 text-amber-200' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="h-[92px] space-y-0.5 overflow-y-auto pr-1 text-[11px] leading-snug">
              {filteredChat.map((m) => (
                <div key={m.id} className="break-words">
                  <span
                    className={
                      m.channel === 'system'
                        ? 'font-bold text-amber-300'
                        : m.channel === 'whisper'
                          ? 'font-bold text-fuchsia-300'
                          : m.channel === 'party'
                            ? 'font-bold text-sky-300'
                            : m.channel === 'emote'
                              ? 'italic text-emerald-300'
                              : 'font-bold text-slate-200'
                    }
                  >
                    {m.from}:{' '}
                  </span>
                  <span className="text-slate-300">{m.text}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleChatSubmit} className="mt-1.5 flex gap-1">
              <input
                data-testid="chat-input"
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="/join oakwood-trail, /dance, /w Name..."
                className="w-full rounded border border-slate-700 bg-slate-900/95 px-2 py-1 text-[11px] text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded bg-amber-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-400"
              >
                Send
              </button>
            </form>
          </div>
        </div>

        {/* BOTTOM-CENTER: Iconic 1-5 Class Skill Bar + Slot 6 Potion + Rest */}
        <div className="pointer-events-auto relative flex flex-col items-center gap-1.5">
          {/* Skill Hover Tooltip */}
          {hoveredSkill !== null && (
            <div className="absolute -top-24 w-[310px] rounded-lg border border-amber-400/70 bg-slate-950/95 p-2.5 text-xs shadow-2xl">
              {hoveredSkill === 6 ? (
                <>
                  <div className="font-black text-rose-300">Crimson Vitality Tonic [Slot 6]</div>
                  <div className="mt-0.5 text-[11px] text-slate-300">{ECONOMY_ITEMS.potion_crimson_tonic!.desc}</div>
                </>
              ) : (
                (() => {
                  const sk = activeClass.skills[hoveredSkill - 1];
                  if (!sk) return null;
                  return (
                    <>
                      <div className="flex items-center justify-between font-black text-amber-200">
                        <span>{sk.name}</span>
                        <span className="text-[10px] text-sky-300">
                          {sk.manaCost} MP · {(sk.cooldownMs / 1000).toFixed(1)}s CD
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-300">{sk.desc}</div>
                    </>
                  );
                })()
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 rounded-2xl border-2 border-amber-400/80 bg-gradient-to-b from-[#231b2e]/95 to-[#110c19]/96 px-3 py-2 shadow-[0_8px_28px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,224,130,0.3)] backdrop-blur-md">
            {activeClass.skills.map((sk) => {
              const locked = classRank < sk.unlockRank;
              const cdUntil = privateData?.cooldowns[sk.slot] ?? 0;
              const gcdUntil = sk.slot >= 2 ? privateData?.gcdUntil ?? 0 : 0;
              const remMs = Math.max(0, Math.max(cdUntil, gcdUntil) - serverNow);
              return (
                <button
                  key={sk.id}
                  type="button"
                  data-testid={`skill-slot-${sk.slot}`}
                  disabled={locked}
                  onMouseEnter={() => setHoveredSkill(sk.slot)}
                  onMouseLeave={() => setHoveredSkill(null)}
                  onClick={() => gameClient.sendIntent({ type: 'cast_skill', slot: sk.slot })}
                  className={`relative flex h-14 w-14 flex-col items-center justify-center rounded-xl border-2 transition ${
                    locked
                      ? 'cursor-not-allowed border-slate-700 bg-slate-900/70 opacity-45'
                      : 'border-amber-400/85 bg-gradient-to-b from-[#332744] to-[#150f20] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:scale-105 hover:border-amber-200 active:scale-95'
                  }`}
                >
                  <span className="absolute top-0.5 left-1 font-mono text-[9px] font-black text-amber-300 drop-shadow">
                    {sk.slot}
                  </span>
                  <SkillIcon skillId={sk.id} slot={sk.slot} />
                  <span className="absolute bottom-0.5 right-1 text-[8px] font-bold text-sky-200 drop-shadow">
                    {locked ? `R${sk.unlockRank}` : sk.manaCost > 0 ? `${sk.manaCost}` : 'AUTO'}
                  </span>
                  {remMs > 0 && !locked && (
                    <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/68 font-mono text-xs font-black text-amber-300">
                      {(remMs / 1000).toFixed(1)}
                    </div>
                  )}
                </button>
              );
            })}

            {/* Slot 6 Consumable Potion */}
            <button
              type="button"
              data-testid="skill-slot-6"
              onMouseEnter={() => setHoveredSkill(6)}
              onMouseLeave={() => setHoveredSkill(null)}
              onClick={() => gameClient.sendIntent({ type: 'cast_skill', slot: 6 })}
              className="relative flex h-14 w-14 flex-col items-center justify-center rounded-xl border-2 border-rose-400/85 bg-gradient-to-b from-rose-950 to-[#180d14] hover:scale-105"
            >
              <span className="absolute top-0.5 left-1 font-mono text-[9px] font-black text-rose-300">6</span>
              <SkillIcon skillId="potion" slot={6} />
              <span className="absolute bottom-0.5 right-1 text-[8.5px] font-black text-amber-200">x{potionCount}</span>
            </button>

            {/* Rest Button */}
            <button
              type="button"
              onClick={() => gameClient.sendIntent({ type: 'rest' })}
              title="Rest (R) — Full HP & MP out of combat"
              className="ml-1 flex h-14 w-12 flex-col items-center justify-center rounded-xl border-2 border-emerald-400/70 bg-gradient-to-b from-emerald-900/80 to-slate-950 text-[10px] font-black text-emerald-200 hover:scale-105 hover:border-emerald-300"
            >
              <span className="text-base leading-none text-rose-300">♥</span>
              <span className="text-[8.5px] text-emerald-300">REST</span>
            </button>
          </div>
        </div>

        {/* BOTTOM-RIGHT: Drop Queue Bar */}
        <div className="pointer-events-auto flex w-[265px] flex-col items-end gap-1.5">
          {pendingDrops.slice(0, 4).map((drop) => (
            <div
              key={drop.dropId}
              data-testid="drop-card"
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-400/80 bg-slate-950/92 px-3 py-2 text-xs shadow-[0_4px_20px_rgba(251,191,36,0.25)]"
            >
              <div className="min-w-0">
                <div className="truncate font-extrabold text-amber-200">
                  {drop.name} {drop.qty > 1 ? `x${drop.qty}` : ''}
                </div>
                <div className="text-[10px] font-bold uppercase text-fuchsia-300">{drop.rarity} Drop</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  data-testid="drop-accept"
                  onClick={() => gameClient.sendIntent({ type: 'drop_decision', dropId: drop.dropId, action: 'accept' })}
                  className="rounded bg-emerald-500 px-2 py-1 text-[10px] font-black text-slate-950 hover:bg-emerald-400"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => gameClient.sendIntent({ type: 'drop_decision', dropId: drop.dropId, action: 'reject' })}
                  className="rounded bg-slate-700 px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-600"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* CLASSIC AQW FULL-WIDTH BOTTOM XP (PURPLE) & CLASS RANK CP (GOLD) STRIPS */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col border-t border-amber-500/50 bg-[#0d0914]">
        <div className="relative h-2 w-full bg-purple-950/80" title={`XP: ${privateData?.xp ?? 0} / ${privateData?.xpNext ?? 120}`}>
          <div className="h-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-purple-400 transition-all duration-200" style={{ width: `${xpPct}%` }} />
        </div>
        <div className="relative h-1.5 w-full bg-amber-950/80" title={`Class Rank ${classRank}: ${classCp} CP`}>
          <div className="h-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-300 transition-all duration-200" style={{ width: `${cpPct}%` }} />
        </div>
      </div>
    </div>
  );
}
