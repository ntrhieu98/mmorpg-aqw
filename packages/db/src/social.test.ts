import crypto from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it as baseIt } from 'vitest';
import {
  MAX_BLOCKED,
  MAX_FRIENDS,
  MAX_GUILD_MEMBERS,
  MAX_PENDING_REQUESTS,
  REPORTS_PER_DAY,
  type GuildMemberAction,
  type GuildRole,
} from '@aethelore/shared';
import { InMemorySocial, type PlayerReport } from './social.js';
import { DrizzlePgRepository, InMemoryTransactionalRepository, type GameRepository } from './transactions.js';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const runId = crypto.randomUUID().slice(0, 6);
let seq = 0;

// Guild names and tags are unique in PostgreSQL, so reruns on one database need fresh ones
const guildName = () => `Gd ${runId} ${seq++}`;
const guildTag = () => Array.from(crypto.randomBytes(5), (b) => (b % 36).toString(36)).join('').toUpperCase();
const NOBODY = '00000000-0000-4000-8000-000000000000';

describe.each([
  { backend: 'memory', enabled: true, open: async (): Promise<GameRepository> => new InMemoryTransactionalRepository() },
  {
    backend: 'postgres',
    enabled: Boolean(TEST_DATABASE_URL),
    open: async (): Promise<GameRepository> => {
      const pg = new DrizzlePgRepository(TEST_DATABASE_URL!);
      await pg.ensureSchema();
      return pg;
    },
  },
])('Friends and guilds ($backend)', ({ enabled, open }) => {
  let repo: GameRepository;
  beforeAll(async () => {
    if (enabled) repo = await open();
  });
  afterAll(async () => {
    await repo?.close?.();
  });
  const it = baseIt.runIf(enabled);

  const people = (n: number, gold = 250) =>
    Promise.all(
      Array.from({ length: n }, async () => (await repo.createGuestAccount(`Sc${runId}_${seq++}`, { gold })).character),
    );
  type Person = Awaited<ReturnType<typeof people>>[number];
  const social = () => repo.social;
  const load = (p: Person) => social().load(p.id);
  const names = (list: Array<{ name: string }>) => list.map((x) => x.name).sort();
  const fails = (promise: Promise<unknown>, code: string) => expect(promise).rejects.toMatchObject({ code });
  const goldOf = async (p: Person) => (await repo.loadCharacter(p.id))!.gold;
  const befriend = async (a: Person, b: Person) => {
    await social().requestFriend(a.id, b.name);
    await social().answerFriendRequest(b.id, a.id, true);
  };
  const found = async (leader: Person) => (await social().createGuild(leader.id, guildName(), guildTag(), 0)).guildId;
  const join = async (inviter: Person, p: Person, guildId: string) => {
    await social().inviteToGuild(inviter.id, p.name);
    await social().answerGuildInvite(p.id, guildId, true);
  };
  const roles = async (p: Person) =>
    Object.fromEntries(((await load(p)).guild?.members ?? []).map((m) => [m.characterId, m.role]));
  /** A guild with a leader, two officers and two members. */
  const staffed = async () => {
    const [leader, officer, officer2, member, member2] = (await people(5)) as [Person, Person, Person, Person, Person];
    const guildId = await found(leader);
    for (const p of [officer, officer2, member, member2]) await join(leader, p, guildId);
    for (const p of [officer, officer2]) await social().manageMember(leader.id, 'promote', p.id);
    return { guildId, leader, officer, officer2, member, member2 };
  };

  it('starts empty', async () => {
    const [a] = (await people(1)) as [Person];
    expect(await load(a)).toEqual({ friends: [], incoming: [], outgoing: [], guild: null, guildInvites: [], blocked: [] });
    await fails(social().load(NOBODY), 'CHARACTER_NOT_FOUND');
  });

  it('needs the other side to accept a friend request', async () => {
    const [a, b] = (await people(2)) as [Person, Person];
    const sent = await social().requestFriend(a.id, b.name.toUpperCase());
    expect(sent).toMatchObject({ status: 'requested', targetId: b.id, targetName: b.name });
    expect(sent.affected.sort()).toEqual([a.id, b.id].sort());
    expect((await load(a)).outgoing).toEqual([{ characterId: b.id, name: b.name, level: 1 }]);
    expect(names((await load(b)).incoming)).toEqual([a.name]);
    expect((await load(b)).friends).toEqual([]);

    await fails(social().requestFriend(a.id, b.name), 'REQUEST_PENDING');
    await fails(social().answerFriendRequest(a.id, b.id, true), 'REQUEST_NOT_FOUND');
    await social().answerFriendRequest(b.id, a.id, true);
    expect(names((await load(a)).friends)).toEqual([b.name]);
    expect(names((await load(b)).friends)).toEqual([a.name]);
    expect((await load(a)).outgoing).toEqual([]);
    expect((await load(b)).incoming).toEqual([]);
    await fails(social().requestFriend(b.id, a.name), 'ALREADY_FRIENDS');

    await social().removeFriend(b.id, a.id);
    expect((await load(a)).friends).toEqual([]);
    expect((await load(b)).friends).toEqual([]);
    await fails(social().removeFriend(a.id, b.id), 'NOT_FRIENDS');
  });

  it('declines, cancels and refuses bad targets', async () => {
    const [a, b] = (await people(2)) as [Person, Person];
    await fails(social().requestFriend(a.id, 'No Such Player'), 'TARGET_NOT_FOUND');
    await fails(social().requestFriend(a.id, a.name), 'CANNOT_TARGET_SELF');
    await social().requestFriend(a.id, b.name);
    await social().answerFriendRequest(b.id, a.id, false);
    expect((await load(a)).outgoing).toEqual([]);
    expect((await load(b)).friends).toEqual([]);

    await social().requestFriend(a.id, b.name);
    await fails(social().cancelFriendRequest(b.id, a.id), 'REQUEST_NOT_FOUND');
    await social().cancelFriendRequest(a.id, b.id);
    expect((await load(b)).incoming).toEqual([]);
    await fails(social().answerFriendRequest(b.id, a.id, true), 'REQUEST_NOT_FOUND');
    await fails(social().answerFriendRequest(b.id, 'not-an-id', true), 'REQUEST_NOT_FOUND');
  });

  it('turns crossed requests into one friendship, also when concurrent', async () => {
    const [a, b, c, d] = (await people(4)) as [Person, Person, Person, Person];
    await social().requestFriend(a.id, b.name);
    expect((await social().requestFriend(b.id, a.name)).status).toBe('accepted');

    const results = await Promise.all([social().requestFriend(c.id, d.name), social().requestFriend(d.id, c.name)]);
    expect(results.map((r) => r.status).sort()).toEqual(['accepted', 'requested']);
    for (const p of [a, b, c, d]) {
      const data = await load(p);
      expect(data.friends).toHaveLength(1);
      expect([...data.incoming, ...data.outgoing]).toEqual([]);
    }
  });

  it('limits friends on both sides', { timeout: 60_000 }, async () => {
    const [hub, extra, ...rest] = (await people(MAX_FRIENDS + 2)) as [Person, Person, ...Person[]];
    await social().requestFriend(extra.id, hub.name);
    for (const p of rest) await befriend(hub, p);
    expect((await load(hub)).friends).toHaveLength(MAX_FRIENDS);
    await fails(social().answerFriendRequest(hub.id, extra.id, true), 'FRIENDS_FULL');
    await fails(social().requestFriend(hub.id, extra.name), 'FRIENDS_FULL');
    await social().cancelFriendRequest(extra.id, hub.id);
    await social().requestFriend(hub.id, extra.name);
    await fails(social().answerFriendRequest(extra.id, hub.id, true), 'FRIENDS_FULL');
  });

  it('limits unanswered friend requests, sent and received', async () => {
    const [sender, receiver, one, two, ...rest] = (await people(MAX_PENDING_REQUESTS + 4)) as [Person, Person, Person, Person, ...Person[]];
    await Promise.all(rest.map((p) => social().requestFriend(sender.id, p.name)));
    await fails(social().requestFriend(sender.id, one.name), 'PENDING_FULL');
    await Promise.all(rest.map((p) => social().requestFriend(p.id, receiver.name)));
    await fails(social().requestFriend(two.id, receiver.name), 'PENDING_FULL');
  });

  it('charges once for a guild and records it', async () => {
    const [a, poor] = (await people(2, 1000)) as [Person, Person];
    for (const cost of [-1, 1.5, Number.NaN]) {
      await fails(social().createGuild(a.id, guildName(), guildTag(), cost), 'INVALID_QUANTITY');
    }
    await fails(social().createGuild(poor.id, guildName(), guildTag(), 1001), 'INSUFFICIENT_FUNDS');
    const name = guildName();
    const tag = guildTag();
    const made = await social().createGuild(a.id, name, tag, 400);
    expect(made).toMatchObject({ gold: 600, affected: [a.id], targetId: made.guildId, targetName: name });
    expect(await goldOf(a)).toBe(600);
    expect((await load(a)).guild).toEqual({
      id: made.guildId,
      name,
      tag,
      myRole: 'leader',
      members: [{ characterId: a.id, name: a.name, level: 1, role: 'leader' }],
    });
    await fails(social().createGuild(a.id, guildName(), guildTag(), 0), 'ALREADY_IN_GUILD');
    await fails(social().createGuild(poor.id, name.toUpperCase(), guildTag(), 100), 'GUILD_NAME_TAKEN');
    await fails(social().createGuild(poor.id, guildName(), tag.toLowerCase(), 100), 'GUILD_TAG_TAKEN');
    expect(await goldOf(poor)).toBe(1000);

    if (repo instanceof InMemoryTransactionalRepository) {
      expect(repo.ledger.filter((l) => l.characterId === a.id || l.characterId === poor.id)).toEqual([
        { characterId: a.id, action: 'guild_create', payload: { guildId: made.guildId, goldCost: 400 } },
      ]);
    } else {
      const pool = new Pool({ connectionString: TEST_DATABASE_URL });
      const { rows } = await pool.query('SELECT character_id, action, payload_json FROM economy_ledger WHERE character_id = ANY($1::uuid[])', [[a.id, poor.id]]);
      await pool.end();
      expect(rows).toEqual([{ character_id: a.id, action: 'guild_create', payload_json: { guildId: made.guildId, goldCost: 400 } }]);
    }
  });

  it('creates one guild when one player asks twice at once', async () => {
    const [a] = (await people(1, 1000)) as [Person];
    const results = await Promise.allSettled([1, 2].map(() => social().createGuild(a.id, guildName(), guildTag(), 400)));
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'ALREADY_IN_GUILD' } });
    expect(await goldOf(a)).toBe(600);
  });

  it('gives a contested name to one player and leaves the other their gold', async () => {
    const [a, b] = (await people(2, 1000)) as [Person, Person];
    const name = guildName();
    const results = await Promise.allSettled([
      social().createGuild(a.id, name.toLowerCase(), guildTag(), 400),
      social().createGuild(b.id, name.toUpperCase(), guildTag(), 400),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'GUILD_NAME_TAKEN' } });
    expect([await goldOf(a), await goldOf(b)].sort()).toEqual([1000, 600].sort());
  });

  it('invites only through leaders and officers, and only free players', async () => {
    const g = await staffed();
    const [x, y, other] = (await people(3)) as [Person, Person, Person];
    await fails(social().inviteToGuild(g.member.id, x.name), 'GUILD_FORBIDDEN');
    await fails(social().inviteToGuild(x.id, y.name), 'NOT_IN_GUILD');
    await fails(social().inviteToGuild(g.leader.id, 'No Such Player'), 'TARGET_NOT_FOUND');
    await fails(social().inviteToGuild(g.leader.id, g.leader.name), 'CANNOT_TARGET_SELF');
    await fails(social().inviteToGuild(g.leader.id, g.member.name), 'ALREADY_IN_GUILD');
    await found(other);
    await fails(social().inviteToGuild(g.leader.id, other.name), 'ALREADY_IN_GUILD');

    const sent = await social().inviteToGuild(g.officer.id, x.name);
    expect(sent.affected.sort()).toEqual([g.officer.id, x.id].sort());
    await fails(social().inviteToGuild(g.leader.id, x.name), 'REQUEST_PENDING');
    expect((await load(x)).guildInvites).toMatchObject([{ guildId: g.guildId, invitedBy: g.officer.name }]);
    expect((await load(x)).guild).toBeNull();

    // The invite outlives the inviter's membership
    await social().leaveGuild(g.officer.id);
    const joined = await social().answerGuildInvite(x.id, g.guildId, true);
    expect(joined.affected.sort()).toEqual([g.leader, g.officer2, g.member, g.member2, x].map((p) => p.id).sort());
    expect((await load(x)).guild).toMatchObject({ id: g.guildId, myRole: 'member' });
    expect((await load(x)).guildInvites).toEqual([]);
  });

  it('declines invites and drops the others on joining or founding', async () => {
    const [a, b, x, y] = (await people(4)) as [Person, Person, Person, Person];
    const first = await found(a);
    const second = await found(b);
    await fails(social().answerGuildInvite(x.id, first, true), 'INVITE_NOT_FOUND');
    await fails(social().answerGuildInvite(x.id, 'not-an-id', true), 'INVITE_NOT_FOUND');
    await social().inviteToGuild(a.id, x.name);
    expect((await social().answerGuildInvite(x.id, first, false)).affected).toEqual([x.id]);
    expect((await load(x)).guildInvites).toEqual([]);
    await fails(social().answerGuildInvite(x.id, first, true), 'INVITE_NOT_FOUND');

    for (const leader of [a, b]) await social().inviteToGuild(leader.id, x.name);
    await social().answerGuildInvite(x.id, second, true);
    expect((await load(x)).guildInvites).toEqual([]);
    await fails(social().answerGuildInvite(x.id, first, true), 'INVITE_NOT_FOUND');

    await social().inviteToGuild(a.id, y.name);
    await found(y);
    expect((await load(y)).guildInvites).toEqual([]);
  });

  it('lets one player accept only one of two invites at once', async () => {
    const [a, b, x] = (await people(3)) as [Person, Person, Person];
    const ids = [await found(a), await found(b)];
    for (const leader of [a, b]) await social().inviteToGuild(leader.id, x.name);
    const results = await Promise.allSettled(ids.map((id) => social().answerGuildInvite(x.id, id, true)));
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const sizes = [(await load(a)).guild!.members.length, (await load(b)).guild!.members.length];
    expect(sizes.sort()).toEqual([1, 2]);
  });

  it('fills the last slot once', { timeout: 60_000 }, async () => {
    const [leader, x, y, ...rest] = (await people(MAX_GUILD_MEMBERS + 1)) as [Person, Person, Person, ...Person[]];
    expect(rest).toHaveLength(MAX_GUILD_MEMBERS - 2);
    const guildId = await found(leader);
    for (const p of rest) await join(leader, p, guildId);
    for (const p of [x, y]) await social().inviteToGuild(leader.id, p.name);
    const results = await Promise.allSettled([x, y].map((p) => social().answerGuildInvite(p.id, guildId, true)));
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'GUILD_FULL' } });
    expect((await load(leader)).guild!.members).toHaveLength(MAX_GUILD_MEMBERS);
  });

  it('limits waiting guild invites', { timeout: 60_000 }, async () => {
    const [x, ...leaders] = (await people(MAX_PENDING_REQUESTS + 2)) as [Person, ...Person[]];
    await Promise.all(leaders.map(found));
    const last = leaders.pop()!;
    for (const leader of leaders) await social().inviteToGuild(leader.id, x.name);
    await fails(social().inviteToGuild(last.id, x.name), 'PENDING_FULL');
  });

  it('enforces every role and action combination', { timeout: 60_000 }, async () => {
    const allowed = new Set([
      'leader kick officer', 'leader kick member', 'leader promote member', 'leader demote officer',
      'leader transfer officer', 'leader transfer member', 'officer kick member',
    ]);
    let g = await staffed();
    for (const actorRole of ['leader', 'officer', 'member'] as GuildRole[]) {
      for (const action of ['kick', 'promote', 'demote', 'transfer'] as GuildMemberAction[]) {
        for (const targetRole of ['leader', 'officer', 'member'] as GuildRole[]) {
          if (actorRole === 'leader' && targetRole === 'leader') continue; // only one leader: that is the self case
          const pick = { leader: g.leader, officer: g.officer, member: g.member };
          const actor = pick[actorRole];
          const target = targetRole === actorRole ? (actorRole === 'officer' ? g.officer2 : g.member2) : pick[targetRole];
          if (!allowed.has(`${actorRole} ${action} ${targetRole}`)) {
            const before = await roles(g.leader);
            await fails(social().manageMember(actor.id, action, target.id), 'GUILD_FORBIDDEN');
            expect(await roles(g.leader)).toEqual(before);
            continue;
          }
          const result = await social().manageMember(actor.id, action, target.id);
          expect(result).toMatchObject({ targetId: target.id, targetName: target.name });
          expect(result.affected).toHaveLength(5);
          const after = await roles(actor);
          expect(after[target.id]).toBe({ kick: undefined, promote: 'officer', demote: 'member', transfer: 'leader' }[action]);
          if (action === 'transfer') expect(after[actor.id]).toBe('officer');
          if (action === 'kick') expect((await load(target)).guild).toBeNull();
          g = await staffed();
        }
      }
    }
    await fails(social().manageMember(g.leader.id, 'kick', g.leader.id), 'CANNOT_TARGET_SELF');
    const [x] = (await people(1)) as [Person];
    await fails(social().manageMember(g.leader.id, 'kick', x.id), 'TARGET_NOT_FOUND');
    await fails(social().manageMember(x.id, 'kick', g.member.id), 'NOT_IN_GUILD');
  });

  it('moves leadership with a transfer, so only the new leader can disband', async () => {
    const g = await staffed();
    await social().manageMember(g.leader.id, 'transfer', g.member.id);
    await fails(social().disbandGuild(g.leader.id), 'GUILD_FORBIDDEN');
    await fails(social().leaveGuild(g.member.id), 'LEADER_CANNOT_LEAVE');
    expect((await social().leaveGuild(g.leader.id)).affected).toHaveLength(5);
    expect((await load(g.leader)).guild).toBeNull();
    await fails(social().leaveGuild(g.leader.id), 'NOT_IN_GUILD');

    const [x] = (await people(1)) as [Person];
    await social().inviteToGuild(g.member.id, x.name);
    const gone = await social().disbandGuild(g.member.id);
    expect(gone.affected.sort()).toEqual([g.officer, g.officer2, g.member, g.member2, x].map((p) => p.id).sort());
    for (const p of [g.officer, g.member, x]) {
      expect(await load(p)).toMatchObject({ guild: null, guildInvites: [] });
    }
    await found(g.officer);
  });

  it('settles a kick against a promotion of the same member', async () => {
    const g = await staffed();
    const [kick, promote] = await Promise.allSettled([
      social().manageMember(g.officer.id, 'kick', g.member.id),
      social().manageMember(g.leader.id, 'promote', g.member.id),
    ]);
    expect([kick.status, promote.status].sort()).toEqual(['fulfilled', 'rejected']);
    expect((await roles(g.leader))[g.member.id]).toBe(kick.status === 'fulfilled' ? undefined : 'officer');
  });

  it('never leaves a guild without a leader', async () => {
    const g = await staffed();
    const [leave, transfer] = await Promise.allSettled([
      social().leaveGuild(g.leader.id),
      social().manageMember(g.leader.id, 'transfer', g.member.id),
    ]);
    expect(transfer.status).toBe('fulfilled');
    if (leave.status === 'rejected') expect(leave.reason).toMatchObject({ code: 'LEADER_CANNOT_LEAVE' });
    const after = await roles(g.member);
    expect(Object.values(after).filter((r) => r === 'leader')).toHaveLength(1);
    expect(after[g.member.id]).toBe('leader');
  });

  const DAY = 24 * 60 * 60 * 1000;
  const NOW = Date.UTC(2026, 0, 10);
  const report = (from: Person, about: Person, at = NOW, extra: Partial<PlayerReport> = {}) =>
    social().report({ reporterId: from.id, reportedId: about.id, reason: 'spam', note: '', evidence: [], now: new Date(at), ...extra });
  /** What the table holds; there is no public way to read reports. */
  const savedReports = async (reporter: Person) => {
    if (repo.social instanceof InMemorySocial) return repo.social.reports.filter((r) => r.reporterId === reporter.id);
    const pool = new Pool({ connectionString: TEST_DATABASE_URL });
    const { rows } = await pool.query(
      'SELECT reporter_id AS "reporterId", reported_id AS "reportedId", reason, note, evidence, created_at AS now FROM player_reports WHERE reporter_id = $1 ORDER BY created_at',
      [reporter.id],
    );
    await pool.end();
    return rows as PlayerReport[];
  };

  it('ends the friendship and requests on block, in both directions', async () => {
    const [a, friend, asked, asker] = (await people(4)) as [Person, Person, Person, Person];
    await befriend(a, friend);
    await social().requestFriend(a.id, asked.name);
    await social().requestFriend(asker.id, a.name);
    for (const other of [friend, asked, asker]) {
      const change = await social().block(a.id, other.id);
      expect(change).toMatchObject({ targetId: other.id, targetName: other.name });
      expect(change.affected.sort()).toEqual([a.id, other.id].sort());
    }
    const mine = await load(a);
    expect([...mine.friends, ...mine.incoming, ...mine.outgoing]).toEqual([]);
    expect(names(mine.blocked)).toEqual(names([friend, asked, asker]));
    expect(await social().blockedIds(a.id)).toHaveLength(3);
    for (const other of [friend, asked, asker]) {
      expect(await load(other)).toEqual({ friends: [], incoming: [], outgoing: [], guild: null, guildInvites: [], blocked: [] });
    }
  });

  it('drops guild invites between the two on block and leaves guildmates in the guild', async () => {
    const [a, b, mate] = (await people(3)) as [Person, Person, Person];
    const guildId = await found(a);
    await join(a, mate, guildId);
    await social().inviteToGuild(a.id, b.name);
    // b was invited by a: when b blocks, a's data does not change
    expect((await social().block(b.id, a.id)).affected).toEqual([b.id]);
    expect((await load(b)).guildInvites).toEqual([]);
    await social().unblock(b.id, a.id);

    await social().inviteToGuild(a.id, b.name);
    expect((await social().block(a.id, b.id)).affected.sort()).toEqual([a.id, b.id].sort());
    expect((await load(b)).guildInvites).toEqual([]);

    expect((await social().block(mate.id, a.id)).affected).toEqual([mate.id]);
    expect((await load(a)).guild!.members).toHaveLength(2);
  });

  it('refuses requests and invites across a block without telling the blocked player', async () => {
    const [a, b] = (await people(2)) as [Person, Person];
    await found(a);
    await social().block(a.id, b.id);
    await fails(social().requestFriend(a.id, b.name), 'TARGET_BLOCKED');
    await fails(social().inviteToGuild(a.id, b.name), 'TARGET_BLOCKED');
    await fails(social().requestFriend(b.id, a.name), 'CANNOT_SEND');
    await found(b);
    // before ALREADY_IN_GUILD
    await fails(social().inviteToGuild(b.id, a.name), 'CANNOT_SEND');
    await fails(social().inviteToGuild(a.id, b.name), 'TARGET_BLOCKED');
    // each side's own block is the one reported to them
    await social().block(b.id, a.id);
    await fails(social().requestFriend(b.id, a.name), 'TARGET_BLOCKED');
  });

  it('blocks and unblocks twice without error and does not restore anything', async () => {
    const [a, b] = (await people(2)) as [Person, Person];
    await befriend(a, b);
    await social().block(a.id, b.id);
    expect((await social().block(a.id, b.id)).affected).toEqual([a.id]);
    expect(await social().blockedIds(a.id)).toEqual([b.id]);
    expect(await social().blockedIds(b.id)).toEqual([]);
    for (let i = 0; i < 2; i++) expect(await social().unblock(a.id, b.id)).toEqual({ affected: [a.id], targetId: b.id, targetName: b.name });
    expect((await load(a)).blocked).toEqual([]);
    expect((await load(a)).friends).toEqual([]);
    expect((await load(b)).friends).toEqual([]);
    await social().requestFriend(b.id, a.name);
  });

  it('rejects bad block and report targets', async () => {
    const [a] = (await people(1)) as [Person];
    await fails(social().block(a.id, a.id), 'CANNOT_TARGET_SELF');
    await fails(report(a, a), 'CANNOT_TARGET_SELF');
    for (const bad of [NOBODY, 'not-an-id']) {
      await fails(social().block(a.id, bad), 'TARGET_NOT_FOUND');
      await fails(social().unblock(a.id, bad), 'TARGET_NOT_FOUND');
      await fails(social().report({ reporterId: a.id, reportedId: bad, reason: 'spam', note: '', evidence: [], now: new Date(NOW) }), 'TARGET_NOT_FOUND');
      await fails(social().block(bad, a.id), 'CHARACTER_NOT_FOUND');
      await fails(social().unblock(bad, a.id), 'CHARACTER_NOT_FOUND');
      await fails(social().report({ reporterId: bad, reportedId: bad, reason: 'spam', note: '', evidence: [], now: new Date(NOW) }), 'CHARACTER_NOT_FOUND');
      expect(await social().blockedIds(bad)).toEqual([]);
    }
  });

  it('limits the block list, counting only new blocks', { timeout: 60_000 }, async () => {
    const [a, extra, ...rest] = (await people(MAX_BLOCKED + 2)) as [Person, Person, ...Person[]];
    await Promise.all(rest.map((p) => social().block(a.id, p.id)));
    await fails(social().block(a.id, extra.id), 'BLOCKED_FULL');
    await social().block(a.id, rest[0]!.id);
    await social().unblock(a.id, rest[0]!.id);
    await social().block(a.id, extra.id);
    expect((await load(a)).blocked).toHaveLength(MAX_BLOCKED);
  });

  it('settles two players blocking each other at once', async () => {
    const [a, b] = (await people(2)) as [Person, Person];
    await befriend(a, b);
    const [first, second] = await Promise.all([social().block(a.id, b.id), social().block(b.id, a.id)]);
    expect([first.affected.length, second.affected.length].sort()).toEqual([1, 2]);
    for (const p of [a, b]) {
      expect((await load(p)).friends).toEqual([]);
      expect((await load(p)).blocked).toHaveLength(1);
    }
  });

  it('keeps one report per target and a daily limit, over a rolling 24 hours', async () => {
    const [a, ...targets] = (await people(REPORTS_PER_DAY + 2)) as [Person, ...Person[]];
    const last = targets.pop()!;
    const first = targets[0]!;
    expect(await report(a, first)).toEqual({ reportedName: first.name });
    await fails(report(a, first, NOW + DAY - 1), 'ALREADY_REPORTED');
    for (const p of targets.slice(1)) await report(a, p);
    await fails(report(a, last, NOW + DAY - 1), 'REPORT_LIMIT');
    await fails(report(a, first, NOW + DAY - 1), 'ALREADY_REPORTED');
    await report(a, first, NOW + DAY);
    await report(a, last, NOW + DAY);
    expect(await savedReports(a)).toHaveLength(REPORTS_PER_DAY + 2);
  });

  it('saves one of two identical reports, and both of two crossed ones, sent at once', async () => {
    const [a, b, c] = (await people(3)) as [Person, Person, Person];
    const same = await Promise.allSettled([report(a, c), report(a, c)]);
    expect(same.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(same.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'ALREADY_REPORTED' } });
    await Promise.all([report(a, b), report(b, a)]);
    expect(await savedReports(a)).toHaveLength(2);
    expect(await savedReports(b)).toHaveLength(1);
  });

  it('stores the report without the characters PostgreSQL rejects', async () => {
    const [a, b] = (await people(2)) as [Person, Person];
    const dirty = 'a\0b\uD800c\uDC00d \u{1F600}';
    const clean = 'abcd \u{1F600}';
    await report(a, b, NOW, { reason: 'offensive_name', note: dirty, evidence: [{ channel: 'whisper', text: dirty, sentAt: NOW }] });
    expect(await savedReports(a)).toEqual([
      {
        reporterId: a.id,
        reportedId: b.id,
        reason: 'offensive_name',
        note: clean,
        evidence: [{ channel: 'whisper', text: clean, sentAt: NOW }],
        now: new Date(NOW),
      },
    ]);
  });

  it('purges only reports made before the given time', async () => {
    // Older than every other report in this file, because the purge is not limited to one player
    const old = Date.UTC(2001, 0, 1);
    await social().purgeReports(new Date(old + DAY));
    const [a, b, c] = (await people(3)) as [Person, Person, Person];
    await report(a, b, old);
    await report(a, c, old + 1000);
    expect(await social().purgeReports(new Date(old))).toBe(0);
    expect(await social().purgeReports(new Date(old + 1000))).toBe(1);
    expect((await savedReports(a)).map((r) => r.reportedId)).toEqual([c.id]);
  });
});
