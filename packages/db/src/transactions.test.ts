import { describe, expect, it } from 'vitest';
import { EconomyError, InMemoryTransactionalRepository, type ItemSpec } from './transactions.js';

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

describe('Anti-Dupe Economy Transactions & Concurrency Guards', () => {
  it('prevents negative gold under 10 concurrent spend calls', async () => {
    const repo = new InMemoryTransactionalRepository();
    const { character } = await repo.createGuestAccount('SpendTester', { gold: 250 });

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
    const repo = new InMemoryTransactionalRepository();
    const { character } = await repo.createGuestAccount('DropTester');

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
    const repo = new InMemoryTransactionalRepository();
    const { character } = await repo.createGuestAccount('UniqueTester');

    await repo.acceptDrop({ characterId: character.id, dropId: 'drop_blade_1', spec: SOULREAVER, qty: 1 });
    await repo.transferBankItem(character.id, SOULREAVER.itemId, 'to_bank', 1);

    await expect(
      repo.acceptDrop({ characterId: character.id, dropId: 'drop_blade_2', spec: SOULREAVER, qty: 1 }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_UNIQUE_ITEM' });
  });

  it('charges 0 Bank slots for ARCHIVE_FREE items while enforcing bankCapacity for NORMAL items', async () => {
    const repo = new InMemoryTransactionalRepository();
    const { character } = await repo.createGuestAccount('BankTagTester', { bankCapacity: 1 });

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
    const repo = new InMemoryTransactionalRepository();
    const { character } = await repo.createGuestAccount('BankRaceTester');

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
    const repo = new InMemoryTransactionalRepository();
    const { character } = await repo.createGuestAccount('MergeTester', { gold: 2000 });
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
    const repo = new InMemoryTransactionalRepository();
    const a = await repo.createGuestAccount('TraderA', { gold: 500 });
    const b = await repo.createGuestAccount('TraderB', { gold: 500 });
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
    const repo = new InMemoryTransactionalRepository();
    const { account, character } = await repo.createGuestAccount('GuestHero', { gold: 777 });
    expect(account.isGuest).toBe(true);

    const upgraded = await repo.upgradeGuestAccount(account.id, 'Aldric', 'SuperSecret#99', 'aldric@aethelore.dev');
    expect(upgraded.id).toBe(account.id);
    expect(upgraded.isGuest).toBe(false);

    const login = await repo.authenticateAccount('ALDRIC', 'SuperSecret#99');
    expect(login.account.id).toBe(account.id);
    expect(login.character.id).toBe(character.id);
    expect(login.character.gold).toBe(777);

    await expect(repo.authenticateAccount('aldric', 'WrongPass')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });
});
