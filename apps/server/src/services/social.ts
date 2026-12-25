import type { GameRepository, SocialChange } from '@aethelore/db';
import {
  GUILD_CREATE_GOLD,
  GUILD_MIN_LEVEL,
  type ClientIntent,
  type SocialData,
  type SocialSyncPayload,
} from '@aethelore/shared';
import { chatEvidence } from './chat-evidence.js';
import type { StructuredLogger } from './logger.js';
import { internalCause } from './public-error.js';
import type { PlayerPresenceEntry, RedisBus, SocialUpdate } from './redis-bus.js';

export type SocialIntent = Extract<
  ClientIntent,
  { type: 'social_refresh' | `friend_${string}` | `guild_${string}` | 'block_player' | 'unblock_player' | 'report_player' }
>;

export interface SocialPlayer {
  characterId: string;
  client: { send(type: string, payload?: unknown): void };
  snapshot: { name: string; gold: number };
  schema: { guildTag: string };
  /** Guild chat is routed by this, because a tag can be reused after a disband. */
  guildId: string;
  /** Numbers of the last reload started and the last one applied. */
  socialSeq: number;
  socialApplied: number;
  /** Character ids this player blocked. */
  blocked: Set<string>;
}

/** What the service needs from the room that owns the players. */
export interface SocialHost<P extends SocialPlayer> {
  players(): Iterable<P>;
  isPresent(player: P): boolean;
  presenceChanged(player: P): void;
  hasLevel(player: P, level: number): boolean;
  enqueueSave<T>(player: P, task: () => Promise<T>): Promise<T>;
  goldChanged(player: P): void;
  transfer(player: P, to: PlayerPresenceEntry): void;
  cancelPartyInvites(characterId: string, otherId: string): void;
}

export class SocialService<P extends SocialPlayer> {
  constructor(
    private readonly deps: { repo: GameRepository; redis: RedisBus; logger: StructuredLogger },
    private readonly host: SocialHost<P>,
  ) {}

  private tell(player: P, text: string): void {
    player.client.send('chat_message', { channel: 'system', from: 'System', text });
  }

  async handle(player: P, intent: SocialIntent): Promise<void> {
    const [bucket, limit, windowMs] =
      intent.type === 'social_refresh'
        ? (['refresh', 2, 1000] as const)
        : intent.type === 'friend_request' || intent.type === 'guild_invite'
          ? (['invite', 10, 60_000] as const)
          : intent.type === 'report_player'
            ? (['report', 5, 60_000] as const)
            : (['change', 20, 10_000] as const);
    // Keyed by character, so rejoining or changing map does not reset it
    if (!this.deps.redis.checkRateLimit(`social:${player.characterId}:${bucket}`, limit, windowMs)) {
      player.client.send('action_error', { code: 'RATE_LIMITED', message: 'Action throttled.' });
      return;
    }

    const social = this.deps.repo.social;
    const id = player.characterId;
    const name = player.snapshot.name;
    switch (intent.type) {
      case 'social_refresh':
        await this.reload(player);
        return;
      case 'friend_request': {
        const change = await social.requestFriend(id, intent.targetName);
        const text = change.status === 'accepted' ? 'accepted your friend request' : 'sent you a friend request';
        this.announce(id, change, { notice: `${name} ${text}.` });
        if (change.status === 'requested') this.tell(player, `Friend request sent to ${change.targetName}.`);
        return;
      }
      case 'friend_action':
        switch (intent.action) {
          case 'accept':
            this.announce(id, await social.answerFriendRequest(id, intent.characterId, true), {
              notice: `${name} accepted your friend request.`,
            });
            return;
          case 'decline':
            this.announce(id, await social.answerFriendRequest(id, intent.characterId, false));
            return;
          case 'cancel':
            this.announce(id, await social.cancelFriendRequest(id, intent.characterId));
            return;
          case 'remove':
            this.announce(id, await social.removeFriend(id, intent.characterId));
            return;
          case 'goto':
            await this.goToFriend(player, intent.characterId);
            return;
        }
        return;
      case 'guild_create': {
        if (!this.host.hasLevel(player, GUILD_MIN_LEVEL)) return;
        const change = await this.host.enqueueSave(player, async () => {
          const created = await social.createGuild(id, intent.name, intent.tag, GUILD_CREATE_GOLD);
          player.snapshot.gold = created.gold;
          this.host.goldChanged(player);
          return created;
        });
        this.announce(id, change);
        return;
      }
      case 'guild_invite': {
        const change = await social.inviteToGuild(id, intent.targetName);
        this.announce(id, change, { notice: `${name} invited you to a guild.` });
        this.tell(player, `Guild invite sent to ${change.targetName}.`);
        return;
      }
      case 'guild_answer':
        this.announce(
          id,
          await social.answerGuildInvite(id, intent.guildId, intent.accept),
          intent.accept ? { notice: `${name} joined the guild.` } : {},
        );
        return;
      case 'guild_member_action': {
        const guildId = player.guildId;
        const change = await social.manageMember(id, intent.action, intent.characterId);
        const kicked = [intent.characterId];
        this.announce(
          id,
          change,
          intent.action === 'kick'
            ? { notice: 'You were removed from the guild.', tell: kicked, revoke: { guildId, characterIds: kicked } }
            : {},
        );
        return;
      }
      case 'guild_leave': {
        const change = await social.leaveGuild(id);
        this.announce(id, change, { revoke: { guildId: change.targetId!, characterIds: [id] } });
        return;
      }
      case 'guild_disband': {
        // The runtime may not have loaded the guild yet, so take it from the result
        const change = await social.disbandGuild(id);
        this.announce(id, change, {
          notice: `${name} disbanded the guild ${change.targetName}.`,
          revoke: { guildId: change.targetId!, characterIds: change.affected },
        });
        return;
      }
      case 'block_player':
      case 'unblock_player': {
        const blocked = intent.type === 'block_player';
        const change = await (blocked ? social.block(id, intent.characterId) : social.unblock(id, intent.characterId));
        const block = { by: id, target: intent.characterId, blocked };
        // At once, also when the published update comes back late
        this.applyBlock(player, block);
        this.announce(id, change, { block });
        this.tell(player, `You ${blocked ? 'blocked' : 'unblocked'} ${change.targetName}.`);
        return;
      }
      case 'report_player': {
        const { reportedName } = await social.report({
          reporterId: id,
          reportedId: intent.characterId,
          reason: intent.reason,
          note: intent.note,
          evidence: chatEvidence.from(id, intent.characterId),
          now: new Date(),
        });
        this.tell(player, `Report about ${reportedName} sent. Thank you.`);
        return;
      }
    }
  }

  private applyBlock(player: P, { target, blocked }: NonNullable<SocialUpdate['block']>): void {
    if (blocked) player.blocked.add(target);
    else player.blocked.delete(target);
    // A load still in flight may predate the change
    player.socialApplied = player.socialSeq;
  }

  /** A change published by any room, this one included. */
  onUpdate(update: SocialUpdate): void {
    const { block } = update;
    // Here because the blocked player is usually not among the affected characters
    if (block?.blocked) this.host.cancelPartyInvites(block.by, block.target);
    for (const player of this.host.players()) {
      if (!update.characterIds.includes(player.characterId)) continue;
      const { revoke, notice } = update;
      // Reaches the room the blocker moved to while the block was being saved
      if (block?.by === player.characterId) this.applyBlock(player, block);
      if (revoke?.characterIds.includes(player.characterId)) {
        // A load still in flight may predate the change, even while no guild is known yet
        player.socialApplied = player.socialSeq;
        // Takes guild chat away now, without waiting for (or depending on) the reload
        if (player.guildId === revoke.guildId) {
          player.guildId = '';
          player.schema.guildTag = '';
          this.host.presenceChanged(player);
        }
      }
      if (notice?.characterIds.includes(player.characterId)) {
        this.tell(player, notice.text);
      }
      void this.reload(player);
    }
  }

  /** Loads the player's friends and guild and sends them. Never rejects. */
  async reload(player: P): Promise<void> {
    const seq = ++player.socialSeq;
    try {
      const data = await this.deps.repo.social.load(player.characterId);
      // A reload that started later may already have been applied
      if (seq <= player.socialApplied || !this.host.isPresent(player)) return;
      player.socialApplied = seq;
      player.blocked = new Set(data.blocked.map((p) => p.characterId));
      player.guildId = data.guild?.id ?? '';
      player.schema.guildTag = data.guild?.tag ?? '';
      this.host.presenceChanged(player);
      player.client.send('social_sync', { ...data, online: this.onlineMaps(data) } satisfies SocialSyncPayload);
    } catch (err) {
      this.deps.logger.error('social_load_failed', { characterId: player.characterId, error: internalCause(err) });
    }
  }

  private onlineMaps(data: SocialData): Record<string, string> {
    const online: Record<string, string> = {};
    for (const person of [...data.friends, ...(data.guild?.members ?? [])]) {
      const found = this.find(person);
      if (found) online[person.characterId] = found.mapId;
    }
    return online;
  }

  /** Presence is keyed by name and can be out of date, so the character has to match too. */
  private find(person: { characterId: string; name: string }): PlayerPresenceEntry | null {
    const found = this.deps.redis.findPlayerByName(person.name);
    return found?.characterId === person.characterId ? found : null;
  }

  private async goToFriend(player: P, friendId: string): Promise<void> {
    const { friends } = await this.deps.repo.social.load(player.characterId);
    if (!this.host.isPresent(player)) return;
    const friend = friends.find((f) => f.characterId === friendId);
    if (!friend) {
      player.client.send('action_error', { code: 'NOT_FRIENDS', message: 'You can only travel to a friend.' });
      return;
    }
    const found = this.find(friend);
    if (!found) {
      player.client.send('action_error', { code: 'TARGET_OFFLINE', message: `${friend.name} is not online.` });
      return;
    }
    this.host.transfer(player, found);
  }

  /** Publishes a change so that every room holding an affected character reloads it. */
  private announce(
    actorId: string,
    change: SocialChange,
    options: { notice?: string; tell?: string[]; revoke?: SocialUpdate['revoke']; block?: SocialUpdate['block'] } = {},
  ): void {
    const { notice, tell, revoke, block } = options;
    this.deps.redis.publishChat({
      channel: 'social',
      characterIds: change.affected,
      notice: notice ? { text: notice, characterIds: tell ?? change.affected.filter((id) => id !== actorId) } : undefined,
      revoke,
      block,
    });
  }
}
