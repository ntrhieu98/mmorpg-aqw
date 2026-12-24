import { useEffect, useState } from 'react';
import {
  GUILD_CREATE_GOLD,
  GUILD_MIN_LEVEL,
  GuildNameSchema,
  GuildTagSchema,
  MAX_BLOCKED,
  MAX_FRIENDS,
  MAX_GUILD_MEMBERS,
  WORLD_MAPS,
  canInviteToGuild,
  canManageMember,
  type GuildInfo,
  type GuildMemberAction,
  type GuildRole,
  type SocialSyncPayload,
} from '@aethelore/shared';
import { useGameStore } from '../store/game-store.js';
import { gameClient } from '../net/game-client.js';
import { ACCEPT, BlockButtons, ConfirmButton, PLAIN, PRIMARY } from './PlayerActions.js';

const INPUT = 'rounded border border-slate-700 bg-slate-950 px-2 py-1 text-amber-100 focus:border-amber-400 focus:outline-none';
const ROW = 'flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2';
const HEADING = 'mb-1 text-xs font-black tracking-wider text-amber-300 uppercase';

const ROLE_ORDER: Record<GuildRole, number> = { leader: 0, officer: 1, member: 2 };
const MEMBER_ACTIONS: Array<{ action: GuildMemberAction; label: string; confirm: boolean }> = [
  { action: 'promote', label: 'Promote', confirm: false },
  { action: 'demote', label: 'Demote', confirm: false },
  { action: 'transfer', label: 'Make Leader', confirm: true },
  { action: 'kick', label: 'Kick', confirm: true },
];

function NameForm({ label, submit, onSubmit }: { label: string; submit: string; onSubmit: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onSubmit(name.trim());
        setName('');
      }}
    >
      <label className="flex flex-col gap-1 font-bold text-slate-300">
        {label}
        <input type="text" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
      </label>
      <button type="submit" disabled={!name.trim()} className={PRIMARY}>
        {submit}
      </button>
    </form>
  );
}

function Presence({ mapId }: { mapId: string | undefined }) {
  return mapId === undefined ? (
    <span className="text-slate-500">○ Offline</span>
  ) : (
    <span className="text-emerald-300">● Online · {WORLD_MAPS[mapId]?.name ?? 'Unknown area'}</span>
  );
}

function FriendsTab({ social }: { social: SocialSyncPayload }) {
  const setModal = useGameStore((s) => s.setModal);
  const startWhisper = useGameStore((s) => s.startWhisper);
  const { friends, incoming, outgoing, online } = social;
  const sorted = [...friends].sort(
    (a, b) => Number(b.characterId in online) - Number(a.characterId in online) || a.name.localeCompare(b.name),
  );
  const act = (action: 'accept' | 'decline' | 'cancel' | 'remove' | 'goto', characterId: string) =>
    gameClient.sendIntent({ type: 'friend_action', action, characterId });

  return (
    <div className="space-y-3">
      <NameForm label="Add a friend by name" submit="Send Request" onSubmit={(targetName) => gameClient.sendIntent({ type: 'friend_request', targetName })} />

      {incoming.length > 0 && (
        <section>
          <h3 className={HEADING}>Incoming requests</h3>
          <ul className="space-y-1">
            {incoming.map((p) => (
              <li key={p.characterId} className={ROW}>
                <span>
                  <b className="text-amber-200">{p.name}</b> · Lv.{p.level}
                </span>
                <span className="flex gap-1">
                  <button type="button" className={ACCEPT} onClick={() => act('accept', p.characterId)}>Accept</button>
                  <button type="button" className={PLAIN} onClick={() => act('decline', p.characterId)}>Decline</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {outgoing.length > 0 && (
        <section>
          <h3 className={HEADING}>Sent requests</h3>
          <ul className="space-y-1">
            {outgoing.map((p) => (
              <li key={p.characterId} className={ROW}>
                <span>
                  <b className="text-amber-200">{p.name}</b> · Lv.{p.level}
                </span>
                <button type="button" className={PLAIN} onClick={() => act('cancel', p.characterId)}>Cancel</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className={HEADING}>
          Friends {friends.length}/{MAX_FRIENDS}
        </h3>
        {friends.length === 0 && <p className="text-slate-400">No friends yet. Add one by name, or inspect a hero nearby.</p>}
        <ul className="space-y-1">
          {sorted.map((p) => (
            <li key={p.characterId} className={ROW}>
              <span>
                <b className="text-amber-200">{p.name}</b> · Lv.{p.level} · <Presence mapId={online[p.characterId]} />
              </span>
              <span className="flex gap-1">
                <button
                  type="button"
                  className={PRIMARY}
                  onClick={() => {
                    startWhisper(p.name);
                    setModal(null);
                  }}
                >
                  Whisper
                </button>
                {p.characterId in online && (
                  <button
                    type="button"
                    className={PLAIN}
                    onClick={() => {
                      act('goto', p.characterId);
                      setModal(null);
                    }}
                  >
                    Go to
                  </button>
                )}
                <ConfirmButton label="Remove" onConfirm={() => act('remove', p.characterId)} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function NoGuild({ social }: { social: SocialSyncPayload }) {
  const level = useGameStore((s) => s.privateData?.level ?? 1);
  const gold = useGameStore((s) => s.privateData?.gold ?? 0);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const parsedName = GuildNameSchema.safeParse(name);
  const parsedTag = GuildTagSchema.safeParse(tag);
  const blocked =
    level < GUILD_MIN_LEVEL
      ? `Requires level ${GUILD_MIN_LEVEL} (you are ${level}).`
      : gold < GUILD_CREATE_GOLD
        ? `Requires ${GUILD_CREATE_GOLD} gold (you have ${gold}).`
        : null;
  const invalid =
    (name && !parsedName.success && `Name: ${parsedName.error.issues[0]?.message}`) ||
    (tag && !parsedTag.success && `Tag: ${parsedTag.error.issues[0]?.message}`) ||
    null;

  return (
    <div className="space-y-3">
      <section>
        <h3 className={HEADING}>Guild invites</h3>
        {social.guildInvites.length === 0 && <p className="text-slate-400">No invites.</p>}
        <ul className="space-y-1">
          {social.guildInvites.map((g) => (
            <li key={g.guildId} className={ROW}>
              <span>
                <b className="text-amber-200">
                  {g.name} [{g.tag}]
                </b>{' '}
                · invited by {g.invitedBy}
              </span>
              <span className="flex gap-1">
                <button type="button" className={ACCEPT} onClick={() => gameClient.sendIntent({ type: 'guild_answer', guildId: g.guildId, accept: true })}>Accept</button>
                <button type="button" className={PLAIN} onClick={() => gameClient.sendIntent({ type: 'guild_answer', guildId: g.guildId, accept: false })}>Decline</button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (blocked || !parsedName.success || !parsedTag.success) return;
          gameClient.sendIntent({ type: 'guild_create', name: parsedName.data, tag: parsedTag.data });
        }}
      >
        <h3 className={HEADING}>Create a guild</h3>
        <p className="text-slate-400">
          Level {GUILD_MIN_LEVEL} and {GUILD_CREATE_GOLD} gold.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 font-bold text-slate-300">
            Guild name
            <input type="text" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1 font-bold text-slate-300">
            Tag
            <input type="text" maxLength={5} value={tag} onChange={(e) => setTag(e.target.value.toUpperCase())} className={`w-24 ${INPUT}`} />
          </label>
          <button type="submit" disabled={Boolean(blocked) || !parsedName.success || !parsedTag.success} className={PRIMARY}>
            Create Guild
          </button>
        </div>
        {(blocked || invalid) && <p className="text-rose-300">{blocked ?? invalid}</p>}
      </form>
    </div>
  );
}

function Guild({ guild, online }: { guild: GuildInfo; online: Record<string, string> }) {
  const myId = useGameStore((s) => s.privateData?.characterId);
  const mapId = useGameStore((s) => s.mapId);
  const presence = (id: string) => (id === myId ? mapId : online[id]);
  const members = [...guild.members].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name));

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-black text-amber-200">
        {guild.name} [{guild.tag}] · {members.length}/{MAX_GUILD_MEMBERS}
      </h3>
      {canInviteToGuild(guild.myRole) && (
        <NameForm label="Invite by name" submit="Invite" onSubmit={(targetName) => gameClient.sendIntent({ type: 'guild_invite', targetName })} />
      )}
      <ul className="space-y-1">
        {members.map((m) => (
          <li key={m.characterId} className={ROW}>
            <span>
              <b className="text-amber-200">{m.name}</b> · <span className="capitalize">{m.role}</span> · Lv.{m.level} ·{' '}
              <Presence mapId={presence(m.characterId)} />
            </span>
            {m.characterId !== myId && (
              <span className="flex flex-wrap gap-1">
                {MEMBER_ACTIONS.filter((a) => canManageMember(guild.myRole, a.action, m.role)).map((a) => {
                  const run = () => gameClient.sendIntent({ type: 'guild_member_action', action: a.action, characterId: m.characterId });
                  return a.confirm ? (
                    <ConfirmButton key={a.action} label={a.label} onConfirm={run} />
                  ) : (
                    <button key={a.action} type="button" className={PLAIN} onClick={run}>
                      {a.label}
                    </button>
                  );
                })}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-1">
        {guild.myRole === 'leader' ? (
          <ConfirmButton key="disband" label="Disband Guild" onConfirm={() => gameClient.sendIntent({ type: 'guild_disband' })} />
        ) : (
          <ConfirmButton key="leave" label="Leave Guild" onConfirm={() => gameClient.sendIntent({ type: 'guild_leave' })} />
        )}
      </div>
    </div>
  );
}

function BlockedTab({ social }: { social: SocialSyncPayload }) {
  return (
    <section>
      <h3 className={HEADING}>
        Blocked {social.blocked.length}/{MAX_BLOCKED}
      </h3>
      {social.blocked.length === 0 && (
        <p className="text-slate-400">You have not blocked anyone. To block a player, click their name in chat or inspect them.</p>
      )}
      <ul className="space-y-1">
        {social.blocked.map((p) => (
          <li key={p.characterId} className={ROW}>
            <span>
              <b className="text-amber-200">{p.name}</b> · Lv.{p.level}
            </span>
            <span className="flex gap-1">
              <BlockButtons player={p} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SocialWindow() {
  const social = useGameStore((s) => s.social);
  const toast = useGameStore((s) => s.toast);
  const [tab, setTab] = useState<'friends' | 'guild' | 'blocked'>('friends');

  // Online status changes on the server without a push, so poll only while the window is open
  useEffect(() => {
    const refresh = () => gameClient.sendIntent({ type: 'social_refresh' });
    refresh();
    const id = window.setInterval(refresh, 5000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="space-y-3 text-xs">
      <div role="tablist" aria-label="Social" className="flex gap-2">
        {(['friends', 'guild', 'blocked'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`social-tab-${t}`}
            aria-selected={tab === t}
            aria-controls="social-panel"
            onClick={() => setTab(t)}
            className={`rounded-lg px-3 py-1.5 font-black capitalize ${tab === t ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'}`}
          >
            {t}
          </button>
        ))}
      </div>
      {/* The HUD toast sits under this window's backdrop, so refusals are repeated here */}
      {toast && (
        <p role="status" className={toast.tone === 'error' ? 'font-bold text-rose-300' : 'font-bold text-amber-200'}>
          {toast.text}
        </p>
      )}
      <div role="tabpanel" id="social-panel" aria-labelledby={`social-tab-${tab}`}>
        {!social ? (
          <p className="text-slate-400">Loading…</p>
        ) : tab === 'friends' ? (
          <FriendsTab social={social} />
        ) : tab === 'blocked' ? (
          <BlockedTab social={social} />
        ) : social.guild ? (
          <Guild key={social.guild.id} guild={social.guild} online={social.online} />
        ) : (
          <NoGuild social={social} />
        )}
      </div>
    </div>
  );
}
