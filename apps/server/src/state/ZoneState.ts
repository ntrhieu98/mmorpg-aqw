import { schema, t, type SchemaType } from '@colyseus/schema';

export const AuraSchema = schema(
  {
    id: t.string().default(''),
    name: t.string().default(''),
    kind: t.string().default('BUFF'),
    stacks: t.uint8().default(1),
    expiresAt: t.float64().default(0),
  },
  'AuraSchema',
);
export type AuraState = SchemaType<typeof AuraSchema>;

export const VitalsSchema = schema(
  {
    hp: t.int32().default(500),
    maxHp: t.int32().default(500),
    mp: t.uint16().default(100),
    maxMp: t.uint16().default(100),
    level: t.uint16().default(1),
    classRank: t.uint8().default(1),
    inCombat: t.boolean().default(false),
    dead: t.boolean().default(false),
  },
  'VitalsSchema',
);
export type VitalsState = SchemaType<typeof VitalsSchema>;

export const AppearanceSchema = schema(
  {
    bodyType: t.string().default('A'),
    classId: t.string().default('vanguard'),
    armorId: t.string().default('armor_vanguard'),
    weaponId: t.string().default('weapon_vanguard_greatsword'),
    helmId: t.string().default('helm_vanguard_plumed'),
    capeId: t.string().default('cape_vanguard_royal'),
    petId: t.string().default('pet_aether_wisp'),
    showHelm: t.boolean().default(true),
    showCape: t.boolean().default(true),
    showPet: t.boolean().default(true),
    colorBase: t.string().default('#b8293d'),
    colorTrim: t.string().default('#e2b548'),
    colorAcc: t.string().default('#3ec6ff'),
    colorHair: t.string().default('#2a1d17'),
    colorSkin: t.string().default('#f2c7a4'),
    colorEye: t.string().default('#38bdf8'),
  },
  'AppearanceSchema',
);
export type AppearanceState = SchemaType<typeof AppearanceSchema>;

export const PlayerSchema = schema(
  {
    sessionId: t.string().default(''),
    characterId: t.string().default(''),
    name: t.string().default('Hero'),
    cellId: t.string().default('Square'),
    x: t.float32().default(800),
    y: t.float32().default(610),
    facing: t.int8().default(1),
    anim: t.string().default('idle'),
    targetId: t.string().default(''),
    partyId: t.string().default(''),
    guildTag: t.string().default(''),
    vitals: t.ref(VitalsSchema),
    appearance: t.ref(AppearanceSchema),
    auras: t.map(AuraSchema),
  },
  'PlayerSchema',
);
export type PlayerState = SchemaType<typeof PlayerSchema>;

export const MonsterSchema = schema(
  {
    id: t.string().default(''),
    defId: t.string().default(''),
    name: t.string().default('Monster'),
    cellId: t.string().default('Enter'),
    level: t.uint16().default(1),
    hp: t.int32().default(300),
    maxHp: t.int32().default(300),
    x: t.float32().default(1000),
    y: t.float32().default(600),
    facing: t.int8().default(-1),
    dead: t.boolean().default(false),
    phase: t.uint8().default(1),
    targetSessionId: t.string().default(''),
    isBoss: t.boolean().default(false),
    isRaidBoss: t.boolean().default(false),
    auras: t.map(AuraSchema),
  },
  'MonsterSchema',
);
export type MonsterState = SchemaType<typeof MonsterSchema>;

export const TelegraphSchema = schema(
  {
    id: t.string().default(''),
    cellId: t.string().default('Sanctum'),
    kind: t.string().default('ground_aoe'),
    label: t.string().default('Rift Collapse'),
    x: t.float32().default(800),
    y: t.float32().default(600),
    radius: t.float32().default(160),
    resolvesAt: t.float64().default(0),
  },
  'TelegraphSchema',
);
export type TelegraphState = SchemaType<typeof TelegraphSchema>;

export const ZoneState = schema(
  {
    mapId: t.string().default('citadel-hub'),
    instanceKey: t.string().default('citadel-hub-1'),
    roomNumber: t.uint32().default(1),
    isPrivate: t.boolean().default(false),
    serverTimeMs: t.float64().default(0),
    players: t.map(PlayerSchema).view(),
    monsters: t.map(MonsterSchema).view(),
    telegraphs: t.map(TelegraphSchema).view(),
  },
  'ZoneState',
);
export type ZoneStateInstance = SchemaType<typeof ZoneState>;
