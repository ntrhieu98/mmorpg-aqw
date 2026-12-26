import { describe, expect, it } from 'vitest';
import { GEAR_SET_PRESETS, PREVIEW_ITEMS, gearSetForAppearance } from './preview-catalog.js';
import { xpToNextLevel } from '../combat/stats.js';
import { CLASSES, ECONOMY_ITEMS, FACTIONS, MERGE_RECIPES, MONSTERS, QUESTS, WORLD_MAPS } from './world-catalog.js';

const GEAR = ['weapon', 'armor', 'helm', 'cape', 'pet'];
const factionIds = Object.keys(FACTIONS);
const presetIds = GEAR_SET_PRESETS.map((g) => g.id);
const npcIds = Object.values(WORLD_MAPS).flatMap((m) => Object.values(m.cells).flatMap((c) => c.npcs.map((n) => n.id)));
const npcIdsOn = (mapId: string) => Object.values(WORLD_MAPS[mapId]!.cells).flatMap((c) => c.npcs.map((n) => n.id));
const spawnsOn = (mapId: string) => Object.values(WORLD_MAPS[mapId]!.cells).flatMap((c) => c.spawns.map((s) => s.monsterId));
const spawned = new Set(Object.keys(WORLD_MAPS).flatMap(spawnsOn));

const droppedItems = new Set([...spawned].flatMap((id) => MONSTERS[id]?.drops.map((d) => d.itemId) ?? []));
const rewardItems = new Set(Object.values(QUESTS).flatMap((q) => q.rewards.itemIds ?? []));
// Given to every new character by createCharacter in packages/db
const starterItems = new Set(['pet_aether_wisp']);
const recipeOutputs = new Set(Object.values(MERGE_RECIPES).map((r) => r.outputItemId));
const earnableRep = new Set(
  [...[...spawned].map((id) => MONSTERS[id]?.factionRep), ...Object.values(QUESTS).map((q) => q.rewards.factionRep)].map((r) => r?.factionId),
);

describe('content catalog integrity', () => {
  it('finds nothing under the built-in keys of an object, since players send ids', () => {
    for (const table of [CLASSES, ECONOMY_ITEMS, MERGE_RECIPES, FACTIONS, MONSTERS, QUESTS, WORLD_MAPS]) {
      for (const key of ['constructor', 'toString', '__proto__']) expect((table as Record<string, unknown>)[key]).toBeUndefined();
    }
  });

  it('stores every entry under its own id', () => {
    for (const table of [CLASSES, ECONOMY_ITEMS, MERGE_RECIPES, FACTIONS, MONSTERS, QUESTS, WORLD_MAPS]) {
      for (const [key, def] of Object.entries(table)) expect(def.id).toBe(key);
    }
    for (const map of Object.values(WORLD_MAPS)) {
      for (const [key, cell] of Object.entries(map.cells)) expect(cell.id).toBe(key);
    }
  });

  it.each(Object.values(CLASSES))('class $id is complete and reachable', (cls) => {
    expect(cls.skills.map((s) => s.slot)).toEqual([1, 2, 3, 4, 5]);
    expect(presetIds).toContain(cls.defaultVisualSet);
    const debuffs = cls.skills.map((s) => s.applyDebuff?.id);
    for (const s of cls.skills) if (s.comboRequiresDebuff) expect(debuffs).toContain(s.comboRequiresDebuff);

    if (cls.starter) return;
    const recipe = Object.values(MERGE_RECIPES).find((r) => ECONOMY_ITEMS[r.outputItemId]?.unlockClassId === cls.id);
    expect(recipe, 'non-starter class needs a recipe for its token').toBeDefined();
    expect(recipe!.requiredFaction).toEqual(cls.unlockFaction);
  });

  it('gives every skill in the game its own id', () => {
    const ids = Object.values(CLASSES).flatMap((c) => c.skills.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(Object.values(ECONOMY_ITEMS))('item $id can be drawn and obtained', (item) => {
    if (item.unlockClassId) expect(CLASSES).toHaveProperty(item.unlockClassId);
    if (GEAR.includes(item.category)) {
      const visual = PREVIEW_ITEMS[item.visualId ?? item.id];
      expect(visual).toBeDefined();
      expect(presetIds).toContain(visual!.setId);
    }
    if (item.category === 'weapon') expect(item.maxDmg!).toBeGreaterThan(item.minDmg!);
    const sold = item.goldPrice > 0 || item.gemPrice > 0;
    expect(sold || recipeOutputs.has(item.id) || droppedItems.has(item.id) || rewardItems.has(item.id) || starterItems.has(item.id)).toBe(true);
    // The world does not draw pets yet, so nobody should pay for one
    if (item.category === 'pet') expect(sold).toBe(false);
  });

  it.each(GEAR_SET_PRESETS)('gear set $id lists items that select its own picture', (set) => {
    for (const id of [set.armorId, set.helmId, set.capeId, set.weaponId]) {
      expect(PREVIEW_ITEMS[id]?.setId).toBe(set.id);
      expect(ECONOMY_ITEMS).toHaveProperty(id);
    }
    expect(gearSetForAppearance(set)).toBe(set);
  });

  it.each(Object.values(MERGE_RECIPES))('recipe $id can be crafted', (recipe) => {
    expect(ECONOMY_ITEMS).toHaveProperty(recipe.outputItemId);
    for (const { itemId, qty } of recipe.ingredients) {
      expect(droppedItems.has(itemId) || rewardItems.has(itemId)).toBe(true);
      expect(qty).toBeLessThanOrEqual(ECONOMY_ITEMS[itemId]!.maxStack);
    }
    if (recipe.requiredFaction) expect(earnableRep).toContain(recipe.requiredFaction.factionId);
  });

  it.each(Object.values(MONSTERS))('monster $id is placed and its rewards exist', (m) => {
    expect(spawned).toContain(m.id);
    expect(m.maxDmg).toBeGreaterThan(m.minDmg);
    if (m.factionRep) expect(factionIds).toContain(m.factionRep.factionId);
    if (m.isRaidBoss) expect(m.raidText).toBeDefined();
    for (const d of m.drops) {
      expect(ECONOMY_ITEMS).toHaveProperty(d.itemId);
      if (d.questId) expect(QUESTS).toHaveProperty(d.questId);
    }
  });

  it.each(Object.values(QUESTS))('quest $id can be finished on its own map', (q) => {
    expect(npcIds).toContain(q.giverNpcId);
    for (const o of q.objectives) {
      if (o.kind === 'kill') {
        expect(spawnsOn(q.mapId)).toContain(o.targetId);
      } else if (o.kind === 'talk') {
        expect(npcIdsOn(q.mapId)).toContain(o.targetId);
        expect(o.count).toBe(1);
      } else {
        // The server only counts kills, talks and temporary quest drops.
        expect(o.kind).toBe('collect_temp');
        const drops = spawnsOn(q.mapId).flatMap((id) => MONSTERS[id]!.drops);
        expect(drops.some((d) => d.itemId === o.targetId && d.questId === q.id)).toBe(true);
      }
    }
    for (const id of q.rewards.itemIds ?? []) expect(ECONOMY_ITEMS).toHaveProperty(id);
    if (q.rewards.factionRep) expect(factionIds).toContain(q.rewards.factionRep.factionId);
  });

  it.each(Object.values(WORLD_MAPS))('map $id has working exits, spawns and no cut-off cells', (map) => {
    expect(map.cells[map.startCell]?.pads).toHaveProperty(map.startPad);
    const reached = new Set([map.startCell]);
    for (const cellId of reached) {
      for (const exit of map.cells[cellId]!.exits) if (!exit.targetMap) reached.add(exit.targetCell);
    }
    expect([...reached].sort()).toEqual(Object.keys(map.cells).sort());

    for (const cell of Object.values(map.cells)) {
      for (const exit of cell.exits) {
        expect(WORLD_MAPS[exit.targetMap ?? map.id]?.cells[exit.targetCell]?.pads).toHaveProperty(exit.targetPad);
      }
      for (const s of cell.spawns) expect(MONSTERS).toHaveProperty(s.monsterId);
    }
  });

  it('connects every map to the hub through doors, in both directions', () => {
    const doors = Object.values(WORLD_MAPS).flatMap((m) =>
      Object.values(m.cells).flatMap((c) => c.exits.filter((e) => e.targetMap).map((e) => ({ from: `${m.id}/${c.id}`, to: `${e.targetMap}/${e.targetCell}` }))),
    );
    const reached = new Set(['citadel-hub']);
    for (const mapId of reached) {
      for (const d of doors) if (d.from.startsWith(`${mapId}/`)) reached.add(d.to.split('/')[0]!);
    }
    expect([...reached].sort()).toEqual(Object.keys(WORLD_MAPS).sort());
    // Otherwise a player can walk into a map and has to use the menu to get out
    for (const m of Object.values(WORLD_MAPS)) {
      if (m.id !== 'citadel-hub') expect(doors.some((d) => d.from.startsWith(`${m.id}/`)), m.id).toBe(true);
    }
  });

  it('keeps doors on the left clear of the chat panel and of arriving players', () => {
    for (const m of Object.values(WORLD_MAPS)) {
      for (const c of Object.values(m.cells)) {
        for (const e of c.exits.filter((e) => e.x < 800)) {
          expect(e.y, `${m.id}/${c.id}/${e.id}`).toBeLessThanOrEqual(505);
          expect(c.pads.Left!.x - e.x, `${m.id}/${c.id}`).toBeGreaterThanOrEqual(150);
        }
      }
    }
  });

  it('keeps NPCs in monster cells clear of spawns, doors, arrivals and the chat panel', () => {
    for (const m of Object.values(WORLD_MAPS)) {
      for (const c of Object.values(m.cells).filter((c) => c.spawns.length)) {
        for (const n of c.npcs) {
          for (const p of [...c.spawns, ...c.exits, ...Object.values(c.pads)]) {
            expect(Math.hypot(n.x - p.x, n.y - p.y), `${c.id}/${n.id}`).toBeGreaterThanOrEqual(150);
          }
          if (n.x < 800) expect(n.y, n.id).toBeLessThanOrEqual(545);
        }
      }
    }
  });

  it('gives HP and damage reduction to all armor, helms and capes, and to no pet', () => {
    for (const item of Object.values(ECONOMY_ITEMS)) {
      const worn = ['armor', 'helm', 'cape'].includes(item.category);
      expect((item.hpPct ?? 0) > 0, item.id).toBe(worn);
      expect((item.damageReduction ?? 0) > 0, item.id).toBe(worn);
    }
    for (const set of GEAR_SET_PRESETS) {
      const parts = [set.armorId, set.helmId, set.capeId].map((id) => ECONOMY_ITEMS[id]!);
      expect(parts.reduce((sum, p) => sum + p.hpPct!, 0), set.id).toBeLessThanOrEqual(0.12 + 1e-9);
      expect(parts.reduce((sum, p) => sum + p.damageReduction!, 0), set.id).toBeLessThanOrEqual(0.08 + 1e-9);
    }
  });

  it('never lowers weapon damage as the level requirement rises', () => {
    const weapons = Object.values(ECONOMY_ITEMS).filter((i) => i.category === 'weapon');
    for (const low of weapons) {
      for (const high of weapons.filter((w) => (w.minLevel ?? 1) > (low.minLevel ?? 1))) {
        expect(high.minDmg!, `${high.id} vs ${low.id}`).toBeGreaterThanOrEqual(low.minDmg!);
        expect(high.maxDmg!, `${high.id} vs ${low.id}`).toBeGreaterThanOrEqual(low.maxDmg!);
      }
    }
  });

  it('gives a healing bonus only to classes that can heal', () => {
    for (const c of Object.values(CLASSES)) {
      const boosted = [c.passiveRank4, c.passiveRank10].some((p) => p.modifiers.healOutPct);
      const heals = c.skills.some((s) => s.kind === 'party_heal' || s.lifestealPct || s.applySelfBuff?.kind === 'HOT');
      if (boosted) expect(heals, c.id).toBe(true);
    }
  });
});

describe('Oakwood story', () => {
  const story = [
    'q_road_to_oakwood',
    'q_oakwood_trial',
    'q_rot_at_the_root',
    'q_thin_the_warband',
    'q_blightbark_hunt',
    'q_splinters_of_light',
    'q_the_scholar',
    'q_heart_of_the_hollow',
  ].map((id) => QUESTS[id]!);
  const npcQuests = Object.values(QUESTS).filter((q) => q.viaNpc);

  it('is one complete chain of eight, in order', () => {
    expect(npcQuests.filter((q) => !q.side)).toEqual(story);
    expect(npcQuests.filter((q) => q.side)).toHaveLength(3);
    expect(story.map((q) => q.requiresQuestId)).toEqual([undefined, ...story.slice(0, -1).map((q) => q.id)]);
  });

  it.each(npcQuests)('$id has short dialogue and placed NPCs', (q) => {
    expect(npcIds).toContain(q.giverNpcId);
    expect(npcIds).toContain(q.turnInNpcId ?? q.giverNpcId);
    for (const lines of [q.lines!.offer, q.lines!.active, q.lines!.done]) {
      expect(lines.length).toBeGreaterThanOrEqual(1);
      expect(lines.length).toBeLessThanOrEqual(3);
      for (const page of lines) expect(page.length, page).toBeLessThanOrEqual(180);
    }
    // Gems stay on the one quest that already paid them
    if (q.id !== 'q_oakwood_trial') expect(q.rewards.gems).toBeUndefined();
    for (const id of q.rewards.itemIds ?? []) expect(ECONOMY_ITEMS[id]!.minLevel ?? 1).toBeLessThanOrEqual(q.minLevel);
  });

  it('never runs more than two pure kill quests in a row', () => {
    const kinds = story.map((q) => (q.objectives.every((o) => o.kind === 'kill') ? 'k' : '-')).join('');
    expect(kinds).not.toContain('kkk');
  });

  it('levels a new character to 10 on the required kills and quest XP alone', () => {
    let level = 1;
    let xp = 0;
    const gain = (amount: number) => {
      xp += amount;
      while (xp >= xpToNextLevel(level)) xp -= xpToNextLevel(level++);
    };
    for (const q of story) {
      expect(level, q.id).toBeGreaterThanOrEqual(q.minLevel);
      for (const o of q.objectives) {
        if (o.kind === 'talk') continue;
        const sources = [...spawned].filter((id) => (o.kind === 'kill' ? id === o.targetId : MONSTERS[id]!.drops.some((d) => d.itemId === o.targetId && d.questId === q.id)));
        // Best case for drops: one kill per item, so bad luck only adds XP
        gain(o.count * Math.min(...sources.map((id) => MONSTERS[id]!.xp)));
      }
      gain(q.rewards.xp);
    }
    expect(level).toBe(10);
  });
});
