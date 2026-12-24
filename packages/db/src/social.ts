import crypto from 'node:crypto';
import { and, count, eq, gt, inArray, lt, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  MAX_BLOCKED,
  MAX_FRIENDS,
  MAX_GUILD_MEMBERS,
  MAX_PENDING_REQUESTS,
  REPORTS_PER_DAY,
  canInviteToGuild,
  canManageMember,
  type ChatEvidence,
  type GuildMemberAction,
  type GuildRole,
  type ReportReason,
  type SocialData,
} from '@aethelore/shared';
import { EconomyError } from './errors.js';
import * as schema from './schema.js';
import { toTakenError, type CharacterSnapshot, type InMemoryTransactionalRepository } from './transactions.js';

/** Who has to be told about a change, and what the change was. */
export interface SocialChange {
  /** Characters whose SocialData changed, the actor included. */
  affected: string[];
  /** The other person or the guild in the change, for the message shown to players. */
  targetId?: string;
  targetName?: string;
}

export interface PlayerReport {
  reporterId: string;
  reportedId: string;
  reason: ReportReason;
  note: string;
  /** Collected by the server from what it delivered to the reporter, never taken from the client. */
  evidence: ChatEvidence[];
  now: Date;
}

/**
 * Friends, guilds, blocks and reports. Every method checks membership, role and limits after taking its locks,
 * and throws an EconomyError without writing anything when the change is not allowed.
 */
export interface SocialRepository {
  load(characterId: string): Promise<SocialData>;
  /** Becomes a friendship at once when the other player had already asked. */
  requestFriend(characterId: string, targetName: string): Promise<SocialChange & { status: 'requested' | 'accepted' }>;
  answerFriendRequest(characterId: string, fromId: string, accept: boolean): Promise<SocialChange>;
  cancelFriendRequest(characterId: string, toId: string): Promise<SocialChange>;
  removeFriend(characterId: string, friendId: string): Promise<SocialChange>;
  /** Takes the gold and creates the guild in one transaction. The caller checks the level. */
  createGuild(characterId: string, name: string, tag: string, goldCost: number): Promise<SocialChange & { guildId: string; gold: number }>;
  inviteToGuild(actorId: string, targetName: string): Promise<SocialChange>;
  answerGuildInvite(characterId: string, guildId: string, accept: boolean): Promise<SocialChange>;
  manageMember(actorId: string, action: GuildMemberAction, targetId: string): Promise<SocialChange>;
  leaveGuild(characterId: string): Promise<SocialChange>;
  disbandGuild(characterId: string): Promise<SocialChange>;
  /**
   * Ends the friendship and cancels requests and guild invites between the two. Blocking twice is not an error.
   * `affected` holds the other player only when their own data changed.
   */
  block(characterId: string, targetId: string): Promise<SocialChange>;
  /** Unblocking someone who is not blocked is not an error. */
  unblock(characterId: string, targetId: string): Promise<SocialChange>;
  /** The characters this one blocked. */
  blockedIds(characterId: string): Promise<string[]>;
  /** The same player once per 24 hours, and REPORTS_PER_DAY reports per 24 hours. */
  report(report: PlayerReport): Promise<{ reportedName: string }>;
  /** Deletes reports made before `before` and returns how many. */
  purgeReports(before: Date): Promise<number>;
}

const fail = (code: EconomyError['code'], message: string) => new EconomyError(code, message);
const noCharacter = () => fail('CHARACTER_NOT_FOUND', 'Character not found');
const noPlayer = () => fail('TARGET_NOT_FOUND', 'No player by that name');
const self = () => fail('CANNOT_TARGET_SELF', 'You cannot choose yourself');
const alreadyFriends = () => fail('ALREADY_FRIENDS', 'You are already friends');
const requestPending = () => fail('REQUEST_PENDING', 'You already sent a request');
const noRequest = () => fail('REQUEST_NOT_FOUND', 'That friend request is gone');
const notFriends = () => fail('NOT_FRIENDS', 'You are not friends');
const friendsFull = () => fail('FRIENDS_FULL', 'A friend list is full');
const pendingFull = () => fail('PENDING_FULL', 'Too many requests are waiting');
const inGuild = () => fail('ALREADY_IN_GUILD', 'Already in a guild');
const notInGuild = () => fail('NOT_IN_GUILD', 'You are not in a guild');
const forbidden = () => fail('GUILD_FORBIDDEN', 'Your guild role does not allow that');
const notAMember = () => fail('TARGET_NOT_FOUND', 'That player is not in your guild');
const alreadyInvited = () => fail('REQUEST_PENDING', 'That player is already invited');
const noInvite = () => fail('INVITE_NOT_FOUND', 'That guild invite is gone');
const guildFull = () => fail('GUILD_FULL', 'That guild is full');
const leaderStays = () => fail('LEADER_CANNOT_LEAVE', 'Pass on leadership or disband the guild first');

// Neutral on purpose: a blocked player must not learn it from this
const cannotSend = () => fail('CANNOT_SEND', 'That cannot be sent to this player');
const unblockFirst = () => fail('TARGET_BLOCKED', 'Unblock this player first');
const blockedFull = () => fail('BLOCKED_FULL', 'Your block list is full');
const alreadyReported = () => fail('ALREADY_REPORTED', 'You already reported this player in the last 24 hours');
const reportLimit = () => fail('REPORT_LIMIT', `You can only send ${REPORTS_PER_DAY} reports in 24 hours`);

const DAY_MS = 24 * 60 * 60 * 1000;

/** Postgres rejects NUL and lone surrogates, so a sender could otherwise make reports about them fail. */
const storable = (text: string) => text.replace(/\0|\p{Surrogate}/gu, '');
const storableReport = (r: PlayerReport): PlayerReport => ({
  ...r,
  note: storable(r.note),
  evidence: r.evidence.map(({ channel, text, sentAt }) => ({ channel, text: storable(text), sentAt })),
});

function assertValidCost(goldCost: number): void {
  if (!Number.isSafeInteger(goldCost) || goldCost < 0) throw fail('INVALID_QUANTITY', 'Invalid cost');
}

const byName = <T extends { name: string }>(list: T[]) => list.sort((a, b) => a.name.localeCompare(b.name));

/** Exact name first; a case-insensitive match counts only when there is exactly one. */
function pickByName<T extends { name: string }>(candidates: T[], name: string): T {
  const exact = candidates.filter((c) => c.name === name);
  const pool = exact.length > 0 ? exact : candidates.filter((c) => c.name.toLowerCase() === name.toLowerCase());
  if (pool.length !== 1) throw noPlayer();
  return pool[0]!;
}

interface MemoryGuild {
  id: string;
  name: string;
  tag: string;
  members: Map<string, GuildRole>;
}

export class InMemorySocial implements SocialRepository {
  private readonly friends = new Map<string, Set<string>>();
  private requests: Array<{ from: string; to: string }> = [];
  private readonly guilds = new Map<string, MemoryGuild>();
  private invites: Array<{ guildId: string; characterId: string; invitedBy: string }> = [];
  private readonly blocks = new Map<string, Set<string>>();
  /** Not private: tests read it, as they would query the table. */
  reports: PlayerReport[] = [];

  constructor(
    private readonly locks: { withLocks<T>(keys: string[], fn: () => Promise<T>): Promise<T> },
    private readonly characters: Map<string, CharacterSnapshot>,
    private readonly ledger: InMemoryTransactionalRepository['ledger'],
  ) {}

  /** `fn` is synchronous, so its checks and writes cannot interleave with another call. */
  private async atomic<T>(fn: () => T): Promise<T> {
    // Yield first so that concurrent tests interleave as they would against a database
    await Promise.resolve();
    return fn();
  }

  private character(id: string): CharacterSnapshot {
    const c = this.characters.get(id);
    if (!c) throw noCharacter();
    return c;
  }

  private person(id: string) {
    const { name, level } = this.character(id);
    return { characterId: id, name, level };
  }

  private friendsOf(id: string): Set<string> {
    let set = this.friends.get(id);
    if (!set) this.friends.set(id, (set = new Set()));
    return set;
  }

  private guildOf(characterId: string): MemoryGuild | undefined {
    return [...this.guilds.values()].find((g) => g.members.has(characterId));
  }

  private myGuild(characterId: string): { guild: MemoryGuild; role: GuildRole } {
    const guild = this.guildOf(characterId);
    if (!guild) throw notInGuild();
    return { guild, role: guild.members.get(characterId)! };
  }

  private hasRequest(from: string, to: string): boolean {
    return this.requests.some((r) => r.from === from && r.to === to);
  }

  private dropRequests(a: string, b: string): void {
    this.requests = this.requests.filter((r) => !(r.from === a && r.to === b) && !(r.from === b && r.to === a));
  }

  private addFriendship(a: string, b: string): void {
    if (this.friendsOf(a).size >= MAX_FRIENDS || this.friendsOf(b).size >= MAX_FRIENDS) throw friendsFull();
    this.dropRequests(a, b);
    this.friendsOf(a).add(b);
    this.friendsOf(b).add(a);
  }

  private change(characterId: string, otherId: string) {
    return { affected: [characterId, otherId], targetId: otherId, targetName: this.character(otherId).name };
  }

  load(characterId: string): Promise<SocialData> {
    return this.atomic(() => {
      this.character(characterId);
      const guild = this.guildOf(characterId);
      return {
        friends: byName([...this.friendsOf(characterId)].map((id) => this.person(id))),
        incoming: byName(this.requests.filter((r) => r.to === characterId).map((r) => this.person(r.from))),
        outgoing: byName(this.requests.filter((r) => r.from === characterId).map((r) => this.person(r.to))),
        guild: guild
          ? {
              id: guild.id,
              name: guild.name,
              tag: guild.tag,
              myRole: guild.members.get(characterId)!,
              members: byName([...guild.members].map(([id, role]) => ({ ...this.person(id), role }))),
            }
          : null,
        guildInvites: byName(
          this.invites
            .filter((i) => i.characterId === characterId)
            .map((i) => {
              const { name, tag } = this.guilds.get(i.guildId)!;
              return { guildId: i.guildId, name, tag, invitedBy: this.character(i.invitedBy).name };
            }),
        ),
        blocked: byName([...(this.blocks.get(characterId) ?? [])].map((id) => this.person(id))),
      };
    });
  }

  requestFriend(characterId: string, targetName: string) {
    return this.atomic(() => {
      this.character(characterId);
      const target = pickByName([...this.characters.values()], targetName).id;
      if (target === characterId) throw self();
      this.assertNotBlocked(characterId, target);
      if (this.friendsOf(characterId).has(target)) throw alreadyFriends();
      if (this.hasRequest(characterId, target)) throw requestPending();
      if (this.hasRequest(target, characterId)) {
        this.addFriendship(characterId, target);
        return { ...this.change(characterId, target), status: 'accepted' as const };
      }
      const sent = this.requests.filter((r) => r.from === characterId).length;
      const received = this.requests.filter((r) => r.to === target).length;
      if (sent >= MAX_PENDING_REQUESTS || received >= MAX_PENDING_REQUESTS) throw pendingFull();
      this.requests.push({ from: characterId, to: target });
      return { ...this.change(characterId, target), status: 'requested' as const };
    });
  }

  answerFriendRequest(characterId: string, fromId: string, accept: boolean) {
    return this.atomic(() => {
      if (!this.hasRequest(fromId, characterId)) throw noRequest();
      if (accept) this.addFriendship(characterId, fromId);
      else this.requests = this.requests.filter((r) => !(r.from === fromId && r.to === characterId));
      return this.change(characterId, fromId);
    });
  }

  cancelFriendRequest(characterId: string, toId: string) {
    return this.atomic(() => {
      if (!this.hasRequest(characterId, toId)) throw noRequest();
      this.requests = this.requests.filter((r) => !(r.from === characterId && r.to === toId));
      return this.change(characterId, toId);
    });
  }

  removeFriend(characterId: string, friendId: string) {
    return this.atomic(() => {
      if (!this.friendsOf(characterId).has(friendId)) throw notFriends();
      this.friendsOf(characterId).delete(friendId);
      this.friendsOf(friendId).delete(characterId);
      return this.change(characterId, friendId);
    });
  }

  async createGuild(characterId: string, name: string, tag: string, goldCost: number) {
    assertValidCost(goldCost);
    // The character lock is what the repository's gold methods take
    return this.locks.withLocks([`char:${characterId}`], () =>
      this.atomic(() => {
        const c = this.character(characterId);
        if (this.guildOf(characterId)) throw inGuild();
        if (c.gold < goldCost) throw fail('INSUFFICIENT_FUNDS', 'Not enough gold');
        const guilds = [...this.guilds.values()];
        if (guilds.some((g) => g.name.toLowerCase() === name.toLowerCase())) throw fail('GUILD_NAME_TAKEN', 'That guild name is taken');
        if (guilds.some((g) => g.tag.toUpperCase() === tag.toUpperCase())) throw fail('GUILD_TAG_TAKEN', 'That guild tag is taken');
        const guildId = crypto.randomUUID();
        c.gold -= goldCost;
        this.ledger.push({ characterId, action: 'guild_create', payload: { guildId, goldCost } });
        this.guilds.set(guildId, { id: guildId, name, tag, members: new Map([[characterId, 'leader']]) });
        this.invites = this.invites.filter((i) => i.characterId !== characterId);
        return { affected: [characterId], targetId: guildId, targetName: name, guildId, gold: c.gold };
      }),
    );
  }

  inviteToGuild(actorId: string, targetName: string) {
    return this.atomic(() => {
      const { guild, role } = this.myGuild(actorId);
      if (!canInviteToGuild(role)) throw forbidden();
      const target = pickByName([...this.characters.values()], targetName).id;
      if (target === actorId) throw self();
      this.assertNotBlocked(actorId, target);
      if (this.guildOf(target)) throw inGuild();
      const waiting = this.invites.filter((i) => i.characterId === target);
      if (waiting.some((i) => i.guildId === guild.id)) throw alreadyInvited();
      if (waiting.length >= MAX_PENDING_REQUESTS) throw pendingFull();
      this.invites.push({ guildId: guild.id, characterId: target, invitedBy: actorId });
      return this.change(actorId, target);
    });
  }

  answerGuildInvite(characterId: string, guildId: string, accept: boolean) {
    return this.atomic(() => {
      const guild = this.guilds.get(guildId);
      const invite = this.invites.find((i) => i.characterId === characterId && i.guildId === guildId);
      if (!guild || !invite) throw noInvite();
      const result = { affected: [characterId], targetId: guildId, targetName: guild.name };
      if (!accept) {
        this.invites = this.invites.filter((i) => i !== invite);
        return result;
      }
      if (this.guildOf(characterId)) throw inGuild();
      if (guild.members.size >= MAX_GUILD_MEMBERS) throw guildFull();
      guild.members.set(characterId, 'member');
      this.invites = this.invites.filter((i) => i.characterId !== characterId);
      return { ...result, affected: [...guild.members.keys()] };
    });
  }

  manageMember(actorId: string, action: GuildMemberAction, targetId: string) {
    return this.atomic(() => {
      const { guild, role } = this.myGuild(actorId);
      if (targetId === actorId) throw self();
      const targetRole = guild.members.get(targetId);
      if (!targetRole) throw notAMember();
      if (!canManageMember(role, action, targetRole)) throw forbidden();
      const affected = [...guild.members.keys()];
      if (action === 'kick') guild.members.delete(targetId);
      else if (action === 'promote') guild.members.set(targetId, 'officer');
      else if (action === 'demote') guild.members.set(targetId, 'member');
      else guild.members.set(targetId, 'leader').set(actorId, 'officer');
      return { affected, targetId, targetName: this.character(targetId).name };
    });
  }

  leaveGuild(characterId: string) {
    return this.atomic(() => {
      const { guild, role } = this.myGuild(characterId);
      if (role === 'leader') throw leaderStays();
      const affected = [...guild.members.keys()];
      guild.members.delete(characterId);
      return { affected, targetId: guild.id, targetName: guild.name };
    });
  }

  disbandGuild(characterId: string) {
    return this.atomic(() => {
      const { guild, role } = this.myGuild(characterId);
      if (role !== 'leader') throw forbidden();
      const invited = this.invites.filter((i) => i.guildId === guild.id).map((i) => i.characterId);
      this.invites = this.invites.filter((i) => i.guildId !== guild.id);
      this.guilds.delete(guild.id);
      return { affected: [...guild.members.keys(), ...invited], targetId: guild.id, targetName: guild.name };
    });
  }

  private assertNotBlocked(actorId: string, targetId: string): void {
    if (this.blocks.get(actorId)?.has(targetId)) throw unblockFirst();
    if (this.blocks.get(targetId)?.has(actorId)) throw cannotSend();
  }

  private target(id: string): CharacterSnapshot {
    const c = this.characters.get(id);
    if (!c) throw noPlayer();
    return c;
  }

  block(characterId: string, targetId: string) {
    return this.atomic(() => {
      this.character(characterId);
      if (targetId === characterId) throw self();
      const targetName = this.target(targetId).name;
      const blocked = this.blocks.get(characterId) ?? new Set<string>();
      if (!blocked.has(targetId) && blocked.size >= MAX_BLOCKED) throw blockedFull();
      this.blocks.set(characterId, blocked.add(targetId));
      const between = (i: { characterId: string; invitedBy: string }) =>
        (i.characterId === characterId && i.invitedBy === targetId) || (i.characterId === targetId && i.invitedBy === characterId);
      const targetChanged =
        this.friendsOf(targetId).has(characterId) ||
        this.hasRequest(characterId, targetId) ||
        this.hasRequest(targetId, characterId) ||
        this.invites.some((i) => i.characterId === targetId && between(i));
      this.friendsOf(characterId).delete(targetId);
      this.friendsOf(targetId).delete(characterId);
      this.dropRequests(characterId, targetId);
      this.invites = this.invites.filter((i) => !between(i));
      return { affected: targetChanged ? [characterId, targetId] : [characterId], targetId, targetName };
    });
  }

  unblock(characterId: string, targetId: string) {
    return this.atomic(() => {
      this.character(characterId);
      const targetName = this.target(targetId).name;
      this.blocks.get(characterId)?.delete(targetId);
      return { affected: [characterId], targetId, targetName };
    });
  }

  blockedIds(characterId: string): Promise<string[]> {
    return this.atomic(() => [...(this.blocks.get(characterId) ?? [])]);
  }

  report(report: PlayerReport) {
    return this.atomic(() => {
      this.character(report.reporterId);
      if (report.reportedId === report.reporterId) throw self();
      const reportedName = this.target(report.reportedId).name;
      const since = report.now.getTime() - DAY_MS;
      const recent = this.reports.filter((r) => r.reporterId === report.reporterId && r.now.getTime() > since);
      if (recent.some((r) => r.reportedId === report.reportedId)) throw alreadyReported();
      if (recent.length >= REPORTS_PER_DAY) throw reportLimit();
      this.reports.push(storableReport(report));
      return { reportedName };
    });
  }

  purgeReports(before: Date): Promise<number> {
    return this.atomic(() => {
      const total = this.reports.length;
      this.reports = this.reports.filter((r) => r.now >= before);
      return total - this.reports.length;
    });
  }
}

type Db = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const { blocks, characters, economyLedger, friendRequests, friendships, guildInvites, guildMembers, guilds, playerReports } = schema;

/** A malformed id finds nothing, as in memory, instead of failing the uuid cast. */
const asId = (value: string): string =>
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) ? value.toLowerCase() : '00000000-0000-0000-0000-000000000000';

const personColumns = { characterId: characters.id, name: characters.name, level: characters.level };

/**
 * Lock order everywhere: character rows by id, then the guild row. Any change to a guild's members,
 * roles or invites holds the guild row, except deleting the joining or founding player's own invites, and a block
 * deleting invites between the two (both are locked, so neither can send or accept one meanwhile).
 */
export class PgSocial implements SocialRepository {
  constructor(private readonly db: Db) {}

  /** Returns the names of the locked characters; the first id must exist. */
  private async lockCharacters(tx: Tx, ids: string[]): Promise<Map<string, string>> {
    const rows = await tx
      .select({ id: characters.id, name: characters.name })
      .from(characters)
      .where(inArray(characters.id, ids))
      .orderBy(characters.id)
      .for('update');
    const names = new Map(rows.map((r) => [r.id, r.name]));
    if (!names.has(ids[0]!)) throw noCharacter();
    return names;
  }

  private async assertNotBlocked(tx: Tx, actorId: string, targetId: string): Promise<void> {
    const rows = await tx
      .select({ by: blocks.blockerId })
      .from(blocks)
      .where(
        or(
          and(eq(blocks.blockerId, actorId), eq(blocks.blockedId, targetId)),
          and(eq(blocks.blockerId, targetId), eq(blocks.blockedId, actorId)),
        ),
      );
    if (rows.some((r) => r.by === actorId)) throw unblockFirst();
    if (rows.length > 0) throw cannotSend();
  }

  private async findByName(tx: Tx, name: string): Promise<string> {
    const rows = await tx
      .select({ id: characters.id, name: characters.name })
      .from(characters)
      .where(sql`lower(${characters.name}) = lower(${name})`);
    return pickByName(rows, name).id;
  }

  private async membership(tx: Tx, characterId: string) {
    const [row] = await tx.select().from(guildMembers).where(eq(guildMembers.characterId, characterId));
    return row;
  }

  private async lockGuild(tx: Tx, guildId: string) {
    const [guild] = await tx.select().from(guilds).where(eq(guilds.id, guildId)).for('update');
    return guild;
  }

  /** The actor's character must already be locked, so they cannot move to another guild meanwhile. */
  private async lockMyGuild(tx: Tx, characterId: string) {
    const seen = await this.membership(tx, characterId);
    if (!seen) throw notInGuild();
    const guild = await this.lockGuild(tx, seen.guildId);
    // Read again: a kick or disband may have committed while we waited for the guild row
    const mine = await this.membership(tx, characterId);
    if (!guild || mine?.guildId !== guild.id) throw notInGuild();
    return { guild, role: mine.role as GuildRole };
  }

  private async memberIds(tx: Tx, guildId: string): Promise<string[]> {
    const rows = await tx.select({ id: guildMembers.characterId }).from(guildMembers).where(eq(guildMembers.guildId, guildId));
    return rows.map((r) => r.id);
  }

  private async hasRequest(tx: Tx, fromId: string, toId: string): Promise<boolean> {
    const rows = await tx.select().from(friendRequests).where(and(eq(friendRequests.fromId, fromId), eq(friendRequests.toId, toId)));
    return rows.length > 0;
  }

  private async deleteRequest(tx: Tx, fromId: string, toId: string): Promise<void> {
    await tx.delete(friendRequests).where(and(eq(friendRequests.fromId, fromId), eq(friendRequests.toId, toId)));
  }

  private async areFriends(tx: Tx, a: string, b: string): Promise<boolean> {
    const rows = await tx.select().from(friendships).where(and(eq(friendships.characterId, a), eq(friendships.friendId, b)));
    return rows.length > 0;
  }

  /** Both characters must be locked. */
  private async addFriendship(tx: Tx, a: string, b: string): Promise<void> {
    for (const id of [a, b]) {
      const [row] = await tx.select({ n: count() }).from(friendships).where(eq(friendships.characterId, id));
      if (row!.n >= MAX_FRIENDS) throw friendsFull();
    }
    await this.deleteRequest(tx, a, b);
    await this.deleteRequest(tx, b, a);
    await tx.insert(friendships).values([
      { characterId: a, friendId: b },
      { characterId: b, friendId: a },
    ]);
  }

  async load(characterId: string): Promise<SocialData> {
    const me = asId(characterId);
    // One snapshot, so a kick or disband committing halfway cannot show a guild without its members
    return this.db.transaction(async (tx) => {
      const [found] = await tx.select({ id: characters.id }).from(characters).where(eq(characters.id, me));
      if (!found) throw noCharacter();
      const friends = await tx
        .select(personColumns)
        .from(friendships)
        .innerJoin(characters, eq(characters.id, friendships.friendId))
        .where(eq(friendships.characterId, me));
      const incoming = await tx
        .select(personColumns)
        .from(friendRequests)
        .innerJoin(characters, eq(characters.id, friendRequests.fromId))
        .where(eq(friendRequests.toId, me));
      const outgoing = await tx
        .select(personColumns)
        .from(friendRequests)
        .innerJoin(characters, eq(characters.id, friendRequests.toId))
        .where(eq(friendRequests.fromId, me));
      const [mine] = await tx
        .select({ id: guilds.id, name: guilds.name, tag: guilds.tag, myRole: guildMembers.role })
        .from(guildMembers)
        .innerJoin(guilds, eq(guilds.id, guildMembers.guildId))
        .where(eq(guildMembers.characterId, me));
      const members = mine
        ? await tx
            .select({ ...personColumns, role: guildMembers.role })
            .from(guildMembers)
            .innerJoin(characters, eq(characters.id, guildMembers.characterId))
            .where(eq(guildMembers.guildId, mine.id))
        : [];
      const invites = await tx
        .select({ guildId: guilds.id, name: guilds.name, tag: guilds.tag, invitedBy: characters.name })
        .from(guildInvites)
        .innerJoin(guilds, eq(guilds.id, guildInvites.guildId))
        .innerJoin(characters, eq(characters.id, guildInvites.invitedBy))
        .where(eq(guildInvites.characterId, me));
      const blocked = await tx
        .select(personColumns)
        .from(blocks)
        .innerJoin(characters, eq(characters.id, blocks.blockedId))
        .where(eq(blocks.blockerId, me));
      return {
        friends: byName(friends),
        incoming: byName(incoming),
        outgoing: byName(outgoing),
        guild: mine
          ? { ...mine, myRole: mine.myRole as GuildRole, members: byName(members.map((m) => ({ ...m, role: m.role as GuildRole }))) }
          : null,
        guildInvites: byName(invites),
        blocked: byName(blocked),
      };
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  }

  requestFriend(characterId: string, targetName: string) {
    const me = asId(characterId);
    return this.db.transaction(async (tx) => {
      // Looked up before locking because the lock order needs both ids
      const target = await this.findByName(tx, targetName);
      const names = await this.lockCharacters(tx, [me, target]);
      if (target === me) throw self();
      await this.assertNotBlocked(tx, me, target);
      const change = { affected: [me, target], targetId: target, targetName: names.get(target)! };
      if (await this.areFriends(tx, me, target)) throw alreadyFriends();
      if (await this.hasRequest(tx, me, target)) throw requestPending();
      if (await this.hasRequest(tx, target, me)) {
        await this.addFriendship(tx, me, target);
        return { ...change, status: 'accepted' as const };
      }
      const [sent] = await tx.select({ n: count() }).from(friendRequests).where(eq(friendRequests.fromId, me));
      const [received] = await tx.select({ n: count() }).from(friendRequests).where(eq(friendRequests.toId, target));
      if (sent!.n >= MAX_PENDING_REQUESTS || received!.n >= MAX_PENDING_REQUESTS) throw pendingFull();
      await tx.insert(friendRequests).values({ fromId: me, toId: target });
      return { ...change, status: 'requested' as const };
    });
  }

  answerFriendRequest(characterId: string, fromId: string, accept: boolean) {
    const me = asId(characterId);
    const from = asId(fromId);
    return this.db.transaction(async (tx) => {
      const names = await this.lockCharacters(tx, [me, from]);
      if (!(await this.hasRequest(tx, from, me))) throw noRequest();
      if (accept) await this.addFriendship(tx, me, from);
      else await this.deleteRequest(tx, from, me);
      return { affected: [me, from], targetId: from, targetName: names.get(from)! };
    });
  }

  cancelFriendRequest(characterId: string, toId: string) {
    const me = asId(characterId);
    const to = asId(toId);
    return this.db.transaction(async (tx) => {
      const names = await this.lockCharacters(tx, [me, to]);
      if (!(await this.hasRequest(tx, me, to))) throw noRequest();
      await this.deleteRequest(tx, me, to);
      return { affected: [me, to], targetId: to, targetName: names.get(to)! };
    });
  }

  removeFriend(characterId: string, friendId: string) {
    const me = asId(characterId);
    const friend = asId(friendId);
    return this.db.transaction(async (tx) => {
      const names = await this.lockCharacters(tx, [me, friend]);
      if (!(await this.areFriends(tx, me, friend))) throw notFriends();
      await tx.delete(friendships).where(
        or(
          and(eq(friendships.characterId, me), eq(friendships.friendId, friend)),
          and(eq(friendships.characterId, friend), eq(friendships.friendId, me)),
        ),
      );
      return { affected: [me, friend], targetId: friend, targetName: names.get(friend)! };
    });
  }

  async createGuild(characterId: string, name: string, tag: string, goldCost: number) {
    assertValidCost(goldCost);
    const me = asId(characterId);
    return this.db
      .transaction(async (tx) => {
        const [char] = await tx.select().from(characters).where(eq(characters.id, me)).for('update');
        if (!char) throw noCharacter();
        if (await this.membership(tx, me)) throw inGuild();
        if (char.gold < goldCost) throw fail('INSUFFICIENT_FUNDS', 'Not enough gold');
        const gold = char.gold - goldCost;
        const guildId = crypto.randomUUID();
        await tx.update(characters).set({ gold, updatedAt: new Date() }).where(eq(characters.id, me));
        await tx.insert(economyLedger).values({
          id: crypto.randomUUID(),
          characterId: me,
          action: 'guild_create',
          payloadJson: { guildId, goldCost },
        });
        // A taken name or tag fails on its unique index, which rolls the gold back
        await tx.insert(guilds).values({ id: guildId, name, tag, leaderId: me });
        await tx.insert(guildMembers).values({ guildId, characterId: me, role: 'leader' });
        await tx.delete(guildInvites).where(eq(guildInvites.characterId, me));
        return { affected: [me], targetId: guildId, targetName: name, guildId, gold };
      })
      .catch((err: unknown) => {
        throw toTakenError(err);
      });
  }

  inviteToGuild(actorId: string, targetName: string) {
    const actor = asId(actorId);
    return this.db.transaction(async (tx) => {
      // A missing name is reported only after the actor's right to invite has been checked
      const found = await this.findByName(tx, targetName).catch((err: unknown) => {
        if (err instanceof EconomyError) return null;
        throw err;
      });
      const names = await this.lockCharacters(tx, found ? [actor, found] : [actor]);
      const { guild, role } = await this.lockMyGuild(tx, actor);
      if (!canInviteToGuild(role)) throw forbidden();
      if (!found) throw noPlayer();
      if (found === actor) throw self();
      await this.assertNotBlocked(tx, actor, found);
      if (await this.membership(tx, found)) throw inGuild();
      const waiting = await tx.select().from(guildInvites).where(eq(guildInvites.characterId, found));
      if (waiting.some((i) => i.guildId === guild.id)) throw alreadyInvited();
      if (waiting.length >= MAX_PENDING_REQUESTS) throw pendingFull();
      await tx.insert(guildInvites).values({ guildId: guild.id, characterId: found, invitedBy: actor });
      return { affected: [actor, found], targetId: found, targetName: names.get(found)! };
    });
  }

  answerGuildInvite(characterId: string, guildId: string, accept: boolean) {
    const me = asId(characterId);
    const wanted = asId(guildId);
    return this.db
      .transaction(async (tx) => {
        await this.lockCharacters(tx, [me]);
        const guild = await this.lockGuild(tx, wanted);
        const mine = and(eq(guildInvites.characterId, me), eq(guildInvites.guildId, wanted));
        const [invite] = await tx.select().from(guildInvites).where(mine);
        if (!guild || !invite) throw noInvite();
        const result = { affected: [me], targetId: guild.id, targetName: guild.name };
        if (!accept) {
          await tx.delete(guildInvites).where(mine);
          return result;
        }
        if (await this.membership(tx, me)) throw inGuild();
        const members = await this.memberIds(tx, guild.id);
        if (members.length >= MAX_GUILD_MEMBERS) throw guildFull();
        await tx.insert(guildMembers).values({ guildId: guild.id, characterId: me, role: 'member' });
        await tx.delete(guildInvites).where(eq(guildInvites.characterId, me));
        return { ...result, affected: [...members, me] };
      })
      .catch((err: unknown) => {
        throw toTakenError(err);
      });
  }

  manageMember(actorId: string, action: GuildMemberAction, targetId: string) {
    const actor = asId(actorId);
    const target = asId(targetId);
    return this.db.transaction(async (tx) => {
      const names = await this.lockCharacters(tx, [actor, target]);
      const { guild, role } = await this.lockMyGuild(tx, actor);
      if (target === actor) throw self();
      const theirs = await this.membership(tx, target);
      if (theirs?.guildId !== guild.id) throw notAMember();
      if (!canManageMember(role, action, theirs.role as GuildRole)) throw forbidden();
      const affected = await this.memberIds(tx, guild.id);
      const setRole = (id: string, next: GuildRole) => tx.update(guildMembers).set({ role: next }).where(eq(guildMembers.characterId, id));
      if (action === 'kick') await tx.delete(guildMembers).where(eq(guildMembers.characterId, target));
      else if (action === 'promote') await setRole(target, 'officer');
      else if (action === 'demote') await setRole(target, 'member');
      else {
        await setRole(target, 'leader');
        await setRole(actor, 'officer');
        await tx.update(guilds).set({ leaderId: target }).where(eq(guilds.id, guild.id));
      }
      return { affected, targetId: target, targetName: names.get(target)! };
    });
  }

  leaveGuild(characterId: string) {
    const me = asId(characterId);
    return this.db.transaction(async (tx) => {
      await this.lockCharacters(tx, [me]);
      const { guild, role } = await this.lockMyGuild(tx, me);
      if (role === 'leader') throw leaderStays();
      const affected = await this.memberIds(tx, guild.id);
      await tx.delete(guildMembers).where(eq(guildMembers.characterId, me));
      return { affected, targetId: guild.id, targetName: guild.name };
    });
  }

  disbandGuild(characterId: string) {
    const me = asId(characterId);
    return this.db.transaction(async (tx) => {
      await this.lockCharacters(tx, [me]);
      const { guild, role } = await this.lockMyGuild(tx, me);
      if (role !== 'leader') throw forbidden();
      // Collected first: deleting the guild cascades to both tables
      const members = await this.memberIds(tx, guild.id);
      const invited = await tx.select({ id: guildInvites.characterId }).from(guildInvites).where(eq(guildInvites.guildId, guild.id));
      await tx.delete(guilds).where(eq(guilds.id, guild.id));
      return { affected: [...members, ...invited.map((i) => i.id)], targetId: guild.id, targetName: guild.name };
    });
  }

  block(characterId: string, targetId: string) {
    const me = asId(characterId);
    const target = asId(targetId);
    return this.db.transaction(async (tx) => {
      // Both rows: the insert's foreign keys lock the target's too, so two mutual blocks would deadlock
      const names = await this.lockCharacters(tx, [me, target]);
      if (target === me) throw self();
      const targetName = names.get(target);
      if (targetName === undefined) throw noPlayer();
      const mine = await tx.select({ id: blocks.blockedId }).from(blocks).where(eq(blocks.blockerId, me));
      if (!mine.some((b) => b.id === target)) {
        if (mine.length >= MAX_BLOCKED) throw blockedFull();
        await tx.insert(blocks).values({ blockerId: me, blockedId: target });
      }
      const friends = await tx
        .delete(friendships)
        .where(
          or(
            and(eq(friendships.characterId, me), eq(friendships.friendId, target)),
            and(eq(friendships.characterId, target), eq(friendships.friendId, me)),
          ),
        )
        .returning({ id: friendships.characterId });
      const requests = await tx
        .delete(friendRequests)
        .where(
          or(
            and(eq(friendRequests.fromId, me), eq(friendRequests.toId, target)),
            and(eq(friendRequests.fromId, target), eq(friendRequests.toId, me)),
          ),
        )
        .returning({ id: friendRequests.fromId });
      const invites = await tx
        .delete(guildInvites)
        .where(
          or(
            and(eq(guildInvites.characterId, me), eq(guildInvites.invitedBy, target)),
            and(eq(guildInvites.characterId, target), eq(guildInvites.invitedBy, me)),
          ),
        )
        .returning({ id: guildInvites.characterId });
      // Friendships and requests show on both sides, an invite only to the invited
      const targetChanged = friends.length > 0 || requests.length > 0 || invites.some((i) => i.id === target);
      return { affected: targetChanged ? [me, target] : [me], targetId: target, targetName };
    });
  }

  unblock(characterId: string, targetId: string) {
    const me = asId(characterId);
    const target = asId(targetId);
    return this.db.transaction(async (tx) => {
      const names = await this.lockCharacters(tx, [me, target]);
      const targetName = names.get(target);
      if (targetName === undefined) throw noPlayer();
      await tx.delete(blocks).where(and(eq(blocks.blockerId, me), eq(blocks.blockedId, target)));
      return { affected: [me], targetId: target, targetName };
    });
  }

  async blockedIds(characterId: string): Promise<string[]> {
    const rows = await this.db.select({ id: blocks.blockedId }).from(blocks).where(eq(blocks.blockerId, asId(characterId)));
    return rows.map((r) => r.id);
  }

  report(report: PlayerReport) {
    const me = asId(report.reporterId);
    const target = asId(report.reportedId);
    return this.db.transaction(async (tx) => {
      // Both rows for the same reason as in block; the reporter's also serializes the limits
      const names = await this.lockCharacters(tx, [me, target]);
      if (target === me) throw self();
      const reportedName = names.get(target);
      if (reportedName === undefined) throw noPlayer();
      const since = new Date(report.now.getTime() - DAY_MS);
      const recent = await tx
        .select({ reportedId: playerReports.reportedId })
        .from(playerReports)
        .where(and(eq(playerReports.reporterId, me), gt(playerReports.createdAt, since)));
      if (recent.some((r) => r.reportedId === target)) throw alreadyReported();
      if (recent.length >= REPORTS_PER_DAY) throw reportLimit();
      const { reason, note, evidence, now } = storableReport(report);
      await tx
        .insert(playerReports)
        .values({ id: crypto.randomUUID(), reporterId: me, reportedId: target, reportedName, reason, note, evidence, createdAt: now });
      return { reportedName };
    });
  }

  async purgeReports(before: Date): Promise<number> {
    const result = await this.db.delete(playerReports).where(lt(playerReports.createdAt, before));
    return result.rowCount ?? 0;
  }
}
