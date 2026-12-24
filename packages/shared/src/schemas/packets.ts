import { z } from 'zod';
import { GuildNameSchema, GuildTagSchema, REPORT_NOTE_MAX, REPORT_REASONS } from '../data/social.js';
import { HexColorSchema } from './appearance.js';

export const ClientIntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('move_to'), x: z.number(), y: z.number() }),
  z.object({ type: z.literal('select_target'), targetId: z.string().nullable() }),
  z.object({ type: z.literal('cast_skill'), slot: z.number().int().min(1).max(6) }),
  z.object({ type: z.literal('rest') }),
  z.object({ type: z.literal('switch_class'), classId: z.string() }),
  z.object({ type: z.literal('equip_item'), itemId: z.string() }),
  z.object({ type: z.literal('unequip_slot'), slot: z.enum(['weapon', 'armor', 'helm', 'cape', 'pet']) }),
  z.object({
    type: z.literal('update_appearance'),
    showHelm: z.boolean().optional(),
    showCape: z.boolean().optional(),
    showPet: z.boolean().optional(),
    bodyType: z.enum(['A', 'B']).optional(),
    colors: z
      .object({
        base: HexColorSchema,
        trim: HexColorSchema,
        acc: HexColorSchema,
        hair: HexColorSchema,
        skin: HexColorSchema,
        eye: HexColorSchema,
      })
      .optional(),
  }),
  z.object({
    type: z.literal('enhance_slot'),
    slot: z.enum(['weapon', 'class', 'helm', 'cape']),
    enhType: z.enum(['fighter', 'thief', 'wizard', 'lucky', 'healer', 'hybrid']),
    perk: z.enum(['emberbrand', 'aegis_ward', 'chrono_spark', 'vampiric_edge', 'elysium_flow', 'penitence']).nullable().optional(),
  }),
  z.object({ type: z.literal('drop_decision'), dropId: z.string(), action: z.enum(['accept', 'reject']) }),
  z.object({ type: z.literal('quest_accept'), questId: z.string() }),
  z.object({ type: z.literal('quest_abandon'), questId: z.string() }),
  z.object({ type: z.literal('quest_turnin'), questId: z.string() }),
  z.object({ type: z.literal('shop_buy'), shopId: z.string(), itemId: z.string() }),
  z.object({ type: z.literal('merge_craft'), recipeId: z.string() }),
  z.object({ type: z.literal('bank_transfer'), itemId: z.string(), direction: z.enum(['to_bank', 'to_bag']), qty: z.number().int().positive().default(1) }),
  z.object({ type: z.literal('cell_exit'), exitId: z.string() }),
  z.object({ type: z.literal('npc_interact'), npcId: z.string() }),
  z.object({ type: z.literal('chat_send'), channel: z.enum(['zone', 'party', 'guild', 'whisper']).default('zone'), text: z.string().min(1).max(200), targetName: z.string().optional() }),
  z.object({ type: z.literal('party_action'), action: z.enum(['invite', 'accept', 'leave']), targetName: z.string().optional() }),
  z.object({ type: z.literal('inspect_player'), sessionId: z.string() }),
  z.object({ type: z.literal('social_refresh') }),
  z.object({ type: z.literal('friend_request'), targetName: z.string().trim().min(1).max(24) }),
  z.object({ type: z.literal('friend_action'), action: z.enum(['accept', 'decline', 'cancel', 'remove', 'goto']), characterId: z.uuid() }),
  z.object({ type: z.literal('guild_create'), name: GuildNameSchema, tag: GuildTagSchema }),
  z.object({ type: z.literal('guild_invite'), targetName: z.string().trim().min(1).max(24) }),
  z.object({ type: z.literal('guild_answer'), guildId: z.uuid(), accept: z.boolean() }),
  z.object({ type: z.literal('guild_member_action'), action: z.enum(['kick', 'promote', 'demote', 'transfer']), characterId: z.uuid() }),
  z.object({ type: z.literal('guild_leave') }),
  z.object({ type: z.literal('guild_disband') }),
  z.object({ type: z.literal('block_player'), characterId: z.uuid() }),
  z.object({ type: z.literal('unblock_player'), characterId: z.uuid() }),
  z.object({
    type: z.literal('report_player'),
    characterId: z.uuid(),
    reason: z.enum(REPORT_REASONS),
    note: z.string().trim().max(REPORT_NOTE_MAX).default(''),
  }),
]);

export type ClientIntent = z.infer<typeof ClientIntentSchema>;
