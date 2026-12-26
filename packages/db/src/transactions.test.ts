import crypto from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it as baseIt } from 'vitest';
import { EconomyError } from './errors.js';
import { DrizzlePgRepository, InMemoryTransactionalRepository, type GameRepository, type ItemSpec } from './transactions.js';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

// Character names (in any case), usernames and emails are unique, so reruns on one database need fresh ones
const runId = crypto.randomUUID().slice(0, 6);
const unique = (label: string) => `${label}_${runId}`;

const RIFT_SHARD: ItemSpec = {
  itemId: 'token_rift_shard',
  storageTag: 'ARCHIVE_FREE',
  unique: false,
  maxStack: 500,
};

const OAK_ESSENCE: ItemSpec = {
  itemId: 'token_oak_essence',
  storageTag: 'NORMAL',
  unique: false,
  maxStack: 300,
};

const SOULREAVER: ItemSpec = {
  itemId: 'weapon_dreadlord_runeblade',
  storageTag: 'ARCHIVE_FREE',
  unique: true,
  maxStack: 1,
};

const NORMAL_HELM: ItemSpec = {
  itemId: 'helm_iron_cap',
  storageTag: 'NORMAL',
  unique: true,
  maxStack: 1,
};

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
])('Anti-Dupe Economy Transactions & Concurrency Guards ($backend)', ({ backend, enabled, open }) => {
  let repo: GameRepository;
  beforeAll(async () => {
    if (enabled) repo = await open();
  });
  afterAll(async () => {
    await repo?.close?.();
  });
  const it = baseIt.runIf(enabled);

  it('prevents negative gold under 10 concurrent spend calls', async () => {
    const { character } = await repo.createGuestAccount(unique('SpendTester'), { gold: 250 });

    const attempts = Array.from({ length: 10 }, (_, idx) =>
      repo
        .spendCurrency(character.id, { gold: 100 }, `shop_buy_${idx}`)
        .then(() => 'ok' as const)
        .catch((err) => (err instanceof EconomyError ? err.code : 'unknown')),
    );
    const results = await Promise.all(attempts);
    const okCount = results.filter((r) => r === 'ok').length;
    const failCount = results.filter((r) => r === 'INSUFFICIENT_FUNDS').length;

    expect(okCount).toBe(2);
    expect(failCount).toBe(8);

    const after = await repo.loadCharacter(character.id);
    expect(after?.gold).toBe(50);
  });

  it('prevents double-accept drop duplication via idempotent dropId locking', async () => {
    const { character } = await repo.createGuestAccount(unique('DropTester'));

    const [first, second] = await Promise.all([
      repo.acceptDrop({ characterId: character.id, dropId: 'drop_boss_001', spec: RIFT_SHARD, qty: 4 }),
      repo.acceptDrop({ characterId: character.id, dropId: 'drop_boss_001', spec: RIFT_SHARD, qty: 4 }),
    ]);

    expect([first.status, second.status].sort()).toEqual(['accepted', 'duplicate_ignored']);
    const after = await repo.loadCharacter(character.id);
    const qty = after?.inventory.find((i) => i.itemId === RIFT_SHARD.itemId)?.qty ?? 0;
    expect(qty).toBe(4);
  });

  it('blocks duplicate Unique drop even when the existing Unique item is stored in Bank', async () => {
    const { character } = await repo.createGuestAccount(unique('UniqueTester'));

    await repo.acceptDrop({ characterId: character.id, dropId: 'drop_blade_1', spec: SOULREAVER, qty: 1 });
    await repo.transferBankItem(character.id, SOULREAVER.itemId, 'to_bank', 1);

    await expect(
      repo.acceptDrop({ characterId: character.id, dropId: 'drop_blade_2', spec: SOULREAVER, qty: 1 }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_UNIQUE_ITEM' });
  });

  it('charges 0 Bank slots for ARCHIVE_FREE items while enforcing bankCapacity for NORMAL items', async () => {
    const { character } = await repo.createGuestAccount(unique('BankTagTester'), { bankCapacity: 1 });

    await repo.acceptDrop({ characterId: character.id, dropId: 'd1', spec: OAK_ESSENCE, qty: 5 });
    await repo.acceptDrop({ characterId: character.id, dropId: 'd2', spec: NORMAL_HELM, qty: 1 });
    await repo.acceptDrop({ characterId: character.id, dropId: 'd3', spec: SOULREAVER, qty: 1 });

    // 1st NORMAL item fills the 1-slot Bank
    await repo.transferBankItem(character.id, OAK_ESSENCE.itemId, 'to_bank', 5);

    // 2nd NORMAL item MUST be rejected (Bank full)
    await expect(
      repo.transferBankItem(character.id, NORMAL_HELM.itemId, 'to_bank', 1),
    ).rejects.toMatchObject({ code: 'BANK_FULL' });

    // ARCHIVE_FREE legendary weapon MUST still fit into the full Bank (0 slots!)
    const res = await repo.transferBankItem(character.id, SOULREAVER.itemId, 'to_bank', 1);
    expect(res).toEqual({ bagQty: 0, bankQty: 1 });
  });

  it('conserves exact item quantity under concurrent bank transfers (zero dupe)', async () => {
    const { character } = await repo.createGuestAccount(unique('BankRaceTester'));

    await repo.acceptDrop({ characterId: character.id, dropId: 'd_race', spec: OAK_ESSENCE, qty: 10 });

    const ops = Array.from({ length: 6 }, () =>
      repo
        .transferBankItem(character.id, OAK_ESSENCE.itemId, 'to_bank', 4)
        .then(() => 'ok' as const)
        .catch(() => 'err' as const),
    );
    const results = await Promise.all(ops);
    expect(results.filter((r) => r === 'ok').length).toBe(2); // 8 moved, 2 left in bag

    const after = await repo.loadCharacter(character.id);
    const bag = after?.inventory.find((i) => i.itemId === OAK_ESSENCE.itemId && i.location === 'bag')?.qty ?? 0;
    const bank = after?.inventory.find((i) => i.itemId === OAK_ESSENCE.itemId && i.location === 'bank')?.qty ?? 0;
    expect(bag).toBe(2);
    expect(bank).toBe(8);
    expect(bag + bank).toBe(10);
  });

  it('rolls back Merge Craft completely when missing an ingredient and commits atomically when valid', async () => {
    const { character } = await repo.createGuestAccount(unique('MergeTester'), { gold: 2000 });
    await repo.acceptDrop({ characterId: character.id, dropId: 'm1', spec: RIFT_SHARD, qty: 10 });

    // Missing OAK_ESSENCE -> must fail without touching gold or RIFT_SHARD
    await expect(
      repo.mergeCraft({
        characterId: character.id,
        recipeId: 'merge_soulreaver',
        goldCost: 1500,
        ingredients: [
          { itemId: RIFT_SHARD.itemId, qty: 10 },
          { itemId: OAK_ESSENCE.itemId, qty: 5 },
        ],
        output: SOULREAVER,
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_ITEMS' });

    const mid = await repo.loadCharacter(character.id);
    expect(mid?.gold).toBe(2000);
    expect(mid?.inventory.find((i) => i.itemId === RIFT_SHARD.itemId)?.qty).toBe(10);

    // Supply missing ingredient -> merge commits atomically
    await repo.acceptDrop({ characterId: character.id, dropId: 'm2', spec: OAK_ESSENCE, qty: 5 });
    const crafted = await repo.mergeCraft({
      characterId: character.id,
      recipeId: 'merge_soulreaver',
      goldCost: 1500,
      ingredients: [
        { itemId: RIFT_SHARD.itemId, qty: 10 },
        { itemId: OAK_ESSENCE.itemId, qty: 5 },
      ],
      output: SOULREAVER,
    });
    expect(crafted).toEqual({ gold: 500, outputQty: 1 });
    const after = await repo.loadCharacter(character.id);
    expect(after?.inventory.find((i) => i.itemId === SOULREAVER.itemId)?.qty).toBe(1);
    expect(after?.inventory.find((i) => i.itemId === RIFT_SHARD.itemId)).toBeUndefined();
  });

  it('executes concurrent opposite-direction trades without deadlock and preserves total gold/items', async () => {
    const a = await repo.createGuestAccount(unique('TraderA'), { gold: 500 });
    const b = await repo.createGuestAccount(unique('TraderB'), { gold: 500 });
    await repo.acceptDrop({ characterId: a.character.id, dropId: 'ta', spec: OAK_ESSENCE, qty: 10 });
    await repo.acceptDrop({ characterId: b.character.id, dropId: 'tb', spec: RIFT_SHARD, qty: 10 });

    // Opposite lock order stress test: A<->B and B<->A fired simultaneously
    await Promise.all([
      repo.tradeItems(
        { characterId: a.character.id, gold: 100, items: [{ spec: OAK_ESSENCE, qty: 3 }] },
        { characterId: b.character.id, gold: 50, items: [{ spec: RIFT_SHARD, qty: 2 }] },
      ),
      repo.tradeItems(
        { characterId: b.character.id, gold: 80, items: [{ spec: RIFT_SHARD, qty: 4 }] },
        { characterId: a.character.id, gold: 20, items: [{ spec: OAK_ESSENCE, qty: 1 }] },
      ),
    ]);

    const afterA = (await repo.loadCharacter(a.character.id))!;
    const afterB = (await repo.loadCharacter(b.character.id))!;
    expect(afterA.gold + afterB.gold).toBe(1000);
    expect(afterA.gold).toBe(510);
    expect(afterB.gold).toBe(490);
    const totalOak =
      (afterA.inventory.find((i) => i.itemId === OAK_ESSENCE.itemId)?.qty ?? 0) +
      (afterB.inventory.find((i) => i.itemId === OAK_ESSENCE.itemId)?.qty ?? 0);
    const totalRift =
      (afterA.inventory.find((i) => i.itemId === RIFT_SHARD.itemId)?.qty ?? 0) +
      (afterB.inventory.find((i) => i.itemId === RIFT_SHARD.itemId)?.qty ?? 0);
    expect(totalOak).toBe(10);
    expect(totalRift).toBe(10);
  });

  it('upgrades Guest account to permanent credentials in-place without losing progress', async () => {
    const { account, character } = await repo.createGuestAccount(unique('GuestHero'), { gold: 777 });
    expect(account.isGuest).toBe(true);

    const upgraded = await repo.upgradeGuestAccount(account.id, unique('Aldric'), 'SuperSecret#99', `${unique('aldric')}@aethelore.dev`);
    expect(upgraded.id).toBe(account.id);
    expect(upgraded.isGuest).toBe(false);

    const login = await repo.authenticateAccount(unique('Aldric').toUpperCase(), 'SuperSecret#99');
    expect(login.account.id).toBe(account.id);
    expect(login.character.id).toBe(character.id);
    expect(login.character.gold).toBe(777);

    await expect(repo.authenticateAccount(unique('aldric'), 'WrongPass')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('charges for a shop item whose ledger reason is longer than 32 characters', async () => {
    const { character } = await repo.createGuestAccount(unique('LongReason'), { gold: 5000 });
    const reason = 'shop_buy:weapon_dreadlord_runeblade';

    await expect(repo.spendCurrency(character.id, { gold: 1200 }, reason)).resolves.toEqual({ gold: 3800, gems: 50 });
  });

  const bagQty = async (characterId: string, itemId: string) =>
    (await repo.loadCharacter(characterId))!.inventory.find((i) => i.itemId === itemId && i.location === 'bag')?.qty ?? 0;

  describe('tradeItems', () => {
    const traders = async (label: string, bagCapacityB?: number) => {
      const a = await repo.createGuestAccount(unique(`${label}A`), { gold: 500 });
      const b = await repo.createGuestAccount(unique(`${label}B`), { gold: 500, bagCapacity: bagCapacityB });
      await repo.acceptDrop({ characterId: a.character.id, dropId: 'oak', spec: OAK_ESSENCE, qty: 10 });
      return { a: a.character.id, b: b.character.id };
    };
    const gold = async (id: string) => (await repo.loadCharacter(id))!.gold;

    it('moves the items to the other player together with the gold', async () => {
      const { a, b } = await traders('Swap');

      await repo.tradeItems(
        { characterId: a, gold: 0, items: [{ spec: OAK_ESSENCE, qty: 3 }] },
        { characterId: b, gold: 100, items: [] },
      );

      expect([await bagQty(a, OAK_ESSENCE.itemId), await bagQty(b, OAK_ESSENCE.itemId)]).toEqual([7, 3]);
      expect([await gold(a), await gold(b)]).toEqual([600, 400]);
    });

    it('counts an item listed twice, so it cannot be duplicated', async () => {
      const { a, b } = await traders('Twice');

      await repo.tradeItems(
        { characterId: a, gold: 0, items: [{ spec: OAK_ESSENCE, qty: 4 }, { spec: OAK_ESSENCE, qty: 5 }] },
        { characterId: b, gold: 0, items: [] },
      );

      expect([await bagQty(a, OAK_ESSENCE.itemId), await bagQty(b, OAK_ESSENCE.itemId)]).toEqual([1, 9]);
    });

    it('changes nothing when the receiver has no free bag slot', async () => {
      const { a, b } = await traders('Full', 6);

      await expect(
        repo.tradeItems({ characterId: a, gold: 0, items: [{ spec: OAK_ESSENCE, qty: 3 }] }, { characterId: b, gold: 100, items: [] }),
      ).rejects.toMatchObject({ code: 'BAG_FULL' });

      expect([await bagQty(a, OAK_ESSENCE.itemId), await gold(a), await gold(b)]).toEqual([10, 500, 500]);
    });

    it('rejects a trade that only partly fits the receiver stack instead of losing the rest', async () => {
      const { a, b } = await traders('Stack');
      await repo.acceptDrop({ characterId: b, dropId: 'oak', spec: OAK_ESSENCE, qty: OAK_ESSENCE.maxStack - 1 });

      await expect(
        repo.tradeItems({ characterId: a, gold: 0, items: [{ spec: OAK_ESSENCE, qty: 3 }] }, { characterId: b, gold: 0, items: [] }),
      ).rejects.toMatchObject({ code: 'MAX_STACK_EXCEEDED' });

      expect(await bagQty(a, OAK_ESSENCE.itemId)).toBe(10);
    });

    it('rejects self-trades, items the sender lacks, and negative or fractional amounts', async () => {
      const { a, b } = await traders('Bad');
      const trade = (goldA: number, qty: number, partner = b) =>
        repo.tradeItems({ characterId: a, gold: goldA, items: [{ spec: OAK_ESSENCE, qty }] }, { characterId: partner, gold: 0, items: [] });

      await expect(trade(0, 1, a)).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
      await expect(trade(-100, 1)).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
      await expect(trade(0.5, 1)).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
      await expect(trade(0, -1)).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
      await expect(trade(0, 1.5)).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
      await expect(trade(0, 11)).rejects.toMatchObject({ code: 'INSUFFICIENT_ITEMS' });

      expect([await bagQty(a, OAK_ESSENCE.itemId), await gold(a), await gold(b)]).toEqual([10, 500, 500]);
    });
  });

  describe('mergeCraft limits', () => {
    // The starter bag holds 6 stacks; the ingredient below takes a 7th
    const crafter = async (label: string, bagCapacity: number) => {
      const { character } = await repo.createGuestAccount(unique(label), { gold: 100, bagCapacity });
      await repo.acceptDrop({ characterId: character.id, dropId: 'oak', spec: OAK_ESSENCE, qty: 5 });
      return character.id;
    };
    const craft = (characterId: string, qty: number) =>
      repo.mergeCraft({ characterId, recipeId: 'r', goldCost: 40, ingredients: [{ itemId: OAK_ESSENCE.itemId, qty }], output: RIFT_SHARD });

    it('keeps gold and ingredients when the output does not fit in the bag', async () => {
      const id = await crafter('CraftFull', 7);

      await expect(craft(id, 3)).rejects.toMatchObject({ code: 'BAG_FULL' });

      expect((await repo.loadCharacter(id))!.gold).toBe(100);
      expect(await bagQty(id, OAK_ESSENCE.itemId)).toBe(5);
    });

    it('can use the slot freed by the last ingredient', async () => {
      const id = await crafter('CraftFreed', 7);

      await expect(craft(id, 5)).resolves.toEqual({ gold: 60, outputQty: 1 });
    });

    it('keeps gold and ingredients when the output stack is full', async () => {
      const id = await crafter('CraftStack', 40);
      await repo.acceptDrop({ characterId: id, dropId: 'rift', spec: RIFT_SHARD, qty: RIFT_SHARD.maxStack });

      await expect(craft(id, 5)).rejects.toMatchObject({ code: 'MAX_STACK_EXCEEDED' });

      expect((await repo.loadCharacter(id))!.gold).toBe(100);
      expect(await bagQty(id, OAK_ESSENCE.itemId)).toBe(5);
    });
  });

  it('removes consumed items, and never more than the bag holds', async () => {
    const { character } = await repo.createGuestAccount(unique('Consumer'));
    await repo.acceptDrop({ characterId: character.id, dropId: 'oak', spec: OAK_ESSENCE, qty: 2 });
    const consume = () => repo.consumeItem(character.id, OAK_ESSENCE.itemId, 1);

    const results = await Promise.allSettled([consume(), consume(), consume()]);

    expect(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])).sort()).toEqual([0, 1]);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'INSUFFICIENT_ITEMS' } });
    expect((await repo.loadCharacter(character.id))!.inventory.some((i) => i.itemId === OAK_ESSENCE.itemId)).toBe(false);
    await expect(repo.consumeItem(character.id, 'potion_crimson_tonic', -1)).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
  });

  it('keeps character names unique regardless of case', async () => {
    const name = unique('CaseName');
    await repo.createGuestAccount(name);

    for (const variant of [name, name.toUpperCase(), ` ${name.toLowerCase()} `]) {
      await expect(repo.createGuestAccount(variant)).rejects.toMatchObject({ code: 'NAME_TAKEN' });
    }
  });

  // The in-memory repository has no unique emails
  baseIt.runIf(enabled && backend === 'postgres')('says which email is taken instead of failing with a database error', async () => {
    const email = `${unique('mail')}@example.com`;
    const [a, b] = [await repo.createGuestAccount(unique('MailA')), await repo.createGuestAccount(unique('MailB'))];
    await repo.upgradeGuestAccount(a.account.id, unique('user_a'), 'secret1', email);
    await expect(repo.upgradeGuestAccount(b.account.id, unique('user_b'), 'secret1', email)).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
  });

  it('forgets quests that are missing from a save, including the last one', async () => {
    const { character } = await repo.createGuestAccount(unique('Abandoner'));
    const active = { status: 'active' as const, progress: {}, completedCount: 0 };
    await repo.saveCharacterProgress(character.id, { quests: { q_one: active, q_two: active } });

    await repo.saveCharacterProgress(character.id, { quests: { q_two: active } });
    expect(Object.keys((await repo.loadCharacter(character.id))!.quests)).toEqual(['q_two']);

    await repo.saveCharacterProgress(character.id, { xp: 5 });
    expect(Object.keys((await repo.loadCharacter(character.id))!.quests)).toEqual(['q_two']);

    await repo.saveCharacterProgress(character.id, { quests: {} });
    expect((await repo.loadCharacter(character.id))!.quests).toEqual({});
  });

  it('keeps when a daily quest was last completed', async () => {
    const { character } = await repo.createGuestAccount(unique('Daily'));
    const q_daily = { status: 'completed' as const, progress: {}, completedCount: 1, lastCompletedAt: 1_798_000_000_000 };
    await repo.saveCharacterProgress(character.id, { quests: { q_daily } });
    expect((await repo.loadCharacter(character.id))!.quests).toEqual({ q_daily });
  });

  describe('completeQuest', () => {
    const complete = (characterId: string, completion = 1, items: ItemSpec[] = [OAK_ESSENCE]) =>
      repo.completeQuest({
        characterId,
        questId: 'q_oakwood_trial',
        completion,
        gold: 240,
        gems: 25,
        items,
        progress: {
          xp: 350,
          classes: { vanguard: { classPoints: 160, unlocked: true } },
          quests: { q_oakwood_trial: { status: 'completed', progress: {}, completedCount: completion } },
          reputations: { order_of_light: 200 },
        },
      });

    it('pays out once when two sessions turn in the same completion', async () => {
      const { character } = await repo.createGuestAccount(unique('QuestRace'), { gold: 100, gems: 0 });

      const results = await Promise.all([complete(character.id), complete(character.id)]);

      expect(results.map((r) => r.status).sort()).toEqual(['completed', 'duplicate_ignored']);
      for (const r of results) expect(r).toMatchObject({ gold: 340, gems: 25 });
      const after = (await repo.loadCharacter(character.id))!;
      expect(after).toMatchObject({ gold: 340, gems: 25, xp: 350 });
      expect(after.inventory.find((i) => i.itemId === OAK_ESSENCE.itemId)?.qty).toBe(1);
    });

    it('saves XP, class points, quest state and reputation together with the payout', async () => {
      const { character } = await repo.createGuestAccount(unique('QuestSave'));

      await complete(character.id);

      const after = (await repo.loadCharacter(character.id))!;
      expect(after.xp).toBe(350);
      expect(after.classes.vanguard?.classPoints).toBe(160);
      expect(after.reputations.order_of_light).toBe(200);
      expect(after.quests.q_oakwood_trial).toEqual({ status: 'completed', progress: {}, completedCount: 1 });
    });

    it('pays again for the next completion of the same quest', async () => {
      const { character } = await repo.createGuestAccount(unique('QuestRepeat'), { gold: 0 });

      await complete(character.id, 1);
      await complete(character.id, 2);

      expect((await repo.loadCharacter(character.id))!.gold).toBe(480);
    });

    it('changes nothing when a reward item does not fit in the bag, so the quest can be turned in later', async () => {
      const { character } = await repo.createGuestAccount(unique('QuestFullBag'), { gold: 0, bagCapacity: 1 });

      await expect(complete(character.id)).rejects.toMatchObject({ code: 'BAG_FULL' });

      const after = (await repo.loadCharacter(character.id))!;
      expect(after).toMatchObject({ gold: 0, gems: character.gems, xp: character.xp });
      expect(after.quests.q_oakwood_trial).toBeUndefined();
      expect(await complete(character.id, 1, [])).toMatchObject({ status: 'completed', gold: 240 });
    });

    it('still pays when the reward is a unique item the player already owns', async () => {
      const { character } = await repo.createGuestAccount(unique('QuestOwned'), { gold: 0 });
      const relic: ItemSpec = { ...OAK_ESSENCE, itemId: 'test_relic', unique: true, maxStack: 1 };

      await complete(character.id, 1, [relic]);

      expect(await complete(character.id, 2, [relic])).toMatchObject({ status: 'completed', gold: 480 });
    });
  });
});

describe.runIf(TEST_DATABASE_URL)('PostgreSQL schema upgrade', () => {
  baseIt('widens economy_ledger.action on a database created with varchar(32), and can run again', async () => {
    // Own schema: altering the shared table would race with the other tests
    const schemaName = `upgrade_${runId}`;
    const admin = new Pool({ connectionString: TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schemaName}`);
    const url = new URL(TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schemaName}`);
    const repo = new DrizzlePgRepository(url.toString());
    try {
      await repo.ensureSchema();
      await admin.query(`ALTER TABLE ${schemaName}.economy_ledger ALTER COLUMN action TYPE varchar(32)`);
      await repo.ensureSchema();
      await repo.ensureSchema();
      const { rows } = await admin.query(
        `SELECT data_type FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'economy_ledger' AND column_name = 'action'`,
        [schemaName],
      );
      expect(rows).toEqual([{ data_type: 'text' }]);
    } finally {
      await repo.close();
      await admin.query(`DROP SCHEMA ${schemaName} CASCADE`);
      await admin.end();
    }
  });

  baseIt('adds the social indexes to guild tables that already exist without them', async () => {
    const schemaName = `social_upgrade_${runId}`;
    const admin = new Pool({ connectionString: TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schemaName}`);
    const url = new URL(TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schemaName}`);
    const repo = new DrizzlePgRepository(url.toString());
    const indexes = ['guild_members_character_uq', 'guilds_name_lower_uq', 'guilds_tag_upper_uq'];
    try {
      await repo.ensureSchema();
      for (const name of indexes) await admin.query(`DROP INDEX ${schemaName}.${name}`);
      await repo.ensureSchema();
      await repo.ensureSchema();
      const { rows } = await admin.query('SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND indexname = ANY($2) ORDER BY 1', [
        schemaName,
        indexes,
      ]);
      expect(rows.map((r) => r.indexname)).toEqual(indexes);
    } finally {
      await repo.close();
      await admin.query(`DROP SCHEMA ${schemaName} CASCADE`);
      await admin.end();
    }
  });

  /** Runs `test` on a schema as it was when names were unique only by exact case. Account ages are given as months. */
  const withOldNames = async (
    label: string,
    rows: Array<{ id: string; month: number; name: string }>,
    test: (repo: DrizzlePgRepository, admin: Pool, schemaName: string) => Promise<void>,
  ) => {
    const schemaName = `${label}_${runId}`;
    const admin = new Pool({ connectionString: TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schemaName}`);
    const url = new URL(TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schemaName}`);
    const repo = new DrizzlePgRepository(url.toString());
    try {
      await repo.ensureSchema();
      await admin.query(`DROP INDEX IF EXISTS ${schemaName}.characters_name_lower_uq`);
      await admin.query(`CREATE INDEX IF NOT EXISTS characters_name_lower_idx ON ${schemaName}.characters (lower(name))`);
      for (const { id, month, name } of rows) {
        await admin.query(`INSERT INTO ${schemaName}.accounts (id, created_at) VALUES ($1, $2)`, [id, new Date(Date.UTC(2024, month))]);
        await admin.query(`INSERT INTO ${schemaName}.characters (id, account_id, name) VALUES ($1, $1, $2)`, [id, name]);
      }
      await test(repo, admin, schemaName);
    } finally {
      await repo.close();
      await admin.query(`DROP SCHEMA ${schemaName} CASCADE`);
      await admin.end();
    }
  };

  const [ID_1, ID_2, ID_3] = ['1', '2', '3'].map((d) => `${d.repeat(8)}-0000-4000-8000-000000000000`) as [string, string, string];
  const namesById = async (admin: Pool, schemaName: string) =>
    (await admin.query(`SELECT name FROM ${schemaName}.characters ORDER BY id`)).rows.map((r) => r.name);

  baseIt('renames names that differ only in case, keeps the oldest account’s, and records each rename once', async () => {
    const rows = [
      { id: ID_1, month: 1, name: 'AETHELRIC STORMWARD' },
      { id: ID_2, month: 0, name: 'Aethelric Stormward' },
      { id: ID_3, month: 2, name: 'aethelric stormward' },
    ];
    await withOldNames('name_case', rows, async (repo, admin, schemaName) => {
      await repo.ensureSchema();
      await repo.ensureSchema();

      const names = await namesById(admin, schemaName);
      expect(names).toEqual([
        expect.stringMatching(/^AETHELRIC STORM_[0-9a-f]{8}$/),
        'Aethelric Stormward',
        expect.stringMatching(/^aethelric storm_[0-9a-f]{8}$/),
      ]);
      const ledger = await admin.query(`SELECT character_id, action, payload_json FROM ${schemaName}.economy_ledger ORDER BY character_id`);
      expect(ledger.rows).toEqual([
        { character_id: ID_1, action: 'character_renamed', payload_json: { oldName: 'AETHELRIC STORMWARD', newName: names[0] } },
        { character_id: ID_3, action: 'character_renamed', payload_json: { oldName: 'aethelric stormward', newName: names[2] } },
      ]);
      const indexes = await admin.query(`SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND indexname LIKE 'characters_name_lower%'`, [schemaName]);
      expect(indexes.rows).toEqual([{ indexname: 'characters_name_lower_uq' }]);
      await expect(repo.createGuestAccount('AeThElRiC StOrMwArD')).rejects.toMatchObject({ code: 'NAME_TAKEN' });
    });
  });

  baseIt('leaves a name alone that looks like a replacement name', async () => {
    const rows = [
      { id: ID_1, month: 0, name: 'Rowan' },
      { id: ID_2, month: 1, name: 'ROWAN' },
      { id: ID_3, month: 2, name: 'rowan_22222222' },
    ];
    await withOldNames('name_clash', rows, async (repo, admin, schemaName) => {
      await repo.ensureSchema();

      expect(await namesById(admin, schemaName)).toEqual(['Rowan', expect.stringMatching(/^ROWAN_[0-9a-f]{8}$/), 'rowan_22222222']);
    });
  });
});
