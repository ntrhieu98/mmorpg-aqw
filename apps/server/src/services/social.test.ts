import type { GameRepository } from '@aethelore/db';
import type { SocialData } from '@aethelore/shared';
import { describe, expect, it, vi } from 'vitest';
import { StructuredLogger } from './logger.js';
import { RedisBus } from './redis-bus.js';
import { SocialService, type SocialPlayer } from './social.js';

const data = (tag: string): SocialData => ({
  friends: [],
  incoming: [],
  outgoing: [],
  guildInvites: [],
  blocked: [],
  guild: { id: `id-${tag}`, name: tag, tag, myRole: 'member', members: [] },
});

function setup(load: () => Promise<SocialData>) {
  const player: SocialPlayer = {
    characterId: 'c1',
    client: { send: vi.fn() },
    snapshot: { name: 'Tester', gold: 0 },
    schema: { guildTag: '' },
    guildId: '',
    socialSeq: 0,
    socialApplied: 0,
    blocked: new Set(),
  };
  const logger = new StructuredLogger('test', true);
  const repo = { social: { load } } as unknown as GameRepository;
  const service = new SocialService(
    { repo, redis: new RedisBus(), logger },
    {
      players: () => [player],
      isPresent: () => true,
      presenceChanged: () => {},
      hasLevel: () => true,
      enqueueSave: (_p, task) => task(),
      goldChanged: () => {},
      transfer: () => {},
      cancelPartyInvites: () => {},
    },
  );
  return { player, service, logger };
}

describe('social reload', () => {
  it('does not apply an older result over a newer one', async () => {
    const pending: Array<(value: SocialData) => void> = [];
    const { player, service } = setup(() => new Promise((resolve) => pending.push(resolve)));
    const older = service.reload(player);
    const newer = service.reload(player);

    pending[1]!(data('NEW'));
    await newer;
    pending[0]!(data('OLD'));
    await older;

    expect(player.schema.guildTag).toBe('NEW');
    expect(player.client.send).toHaveBeenCalledTimes(1);
  });

  it('drops a load still in flight when the guild is revoked, even if the next load fails', async () => {
    let finish!: (value: SocialData) => void;
    const load = vi
      .fn<() => Promise<SocialData>>()
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
      .mockRejectedValue(new Error('db down'));
    const { player, service } = setup(load);
    const joining = service.reload(player);

    service.onUpdate({ channel: 'social', characterIds: ['c1'], revoke: { guildId: 'id-OLD', characterIds: ['c1'] } });
    finish(data('OLD'));
    await joining;

    expect(player.guildId).toBe('');
    expect(player.schema.guildTag).toBe('');
  });

  it('keeps the old block list when a reload fails', async () => {
    const { player, service } = setup(() => Promise.reject(new Error('db down')));
    player.blocked.add('c2');

    await service.reload(player);

    expect([...player.blocked]).toEqual(['c2']);
  });

  it('does not let a load still in flight undo a block', async () => {
    let finish!: (value: SocialData) => void;
    const load = vi
      .fn<() => Promise<SocialData>>()
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
      .mockRejectedValue(new Error('db down'));
    const { player, service } = setup(load);
    const joining = service.reload(player);

    service.onUpdate({ channel: 'social', characterIds: ['c1'], block: { by: 'c1', target: 'c2', blocked: true } });
    finish(data('OLD'));
    await joining;

    expect([...player.blocked]).toEqual(['c2']);
  });

  it('logs a database failure instead of rejecting', async () => {
    const { player, service, logger } = setup(() => Promise.reject(new Error('db down')));
    const error = vi.spyOn(logger, 'error');

    await expect(service.reload(player)).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith('social_load_failed', { characterId: 'c1', error: 'db down' });
  });
});
