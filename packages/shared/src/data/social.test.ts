import { describe, expect, it } from 'vitest';
import { ClientIntentSchema } from '../schemas/packets.js';
import {
  CharacterNameSchema,
  GuildNameSchema,
  GuildTagSchema,
  REPORT_NOTE_MAX,
  canInviteToGuild,
  canManageMember,
  type GuildMemberAction,
  type GuildRole,
} from './social.js';

const ROLES: GuildRole[] = ['leader', 'officer', 'member'];
const ACTIONS: GuildMemberAction[] = ['kick', 'promote', 'demote', 'transfer'];

describe('guild permissions', () => {
  it('allows exactly the approved actions', () => {
    const allowed = ROLES.flatMap((actor) =>
      ACTIONS.flatMap((action) => ROLES.filter((target) => canManageMember(actor, action, target)).map((target) => `${actor} ${action} ${target}`)),
    );
    expect(allowed).toEqual([
      'leader kick officer',
      'leader kick member',
      'leader promote member',
      'leader demote officer',
      'leader transfer officer',
      'leader transfer member',
      'officer kick member',
    ]);
    expect(ROLES.filter(canInviteToGuild)).toEqual(['leader', 'officer']);
  });
});

describe('guild name and tag', () => {
  it('trims names and upper-cases tags', () => {
    expect(CharacterNameSchema.parse(' Hidden Hero ')).toBe('Hidden Hero');
    expect(GuildNameSchema.parse('  Dawn Wardens ')).toBe('Dawn Wardens');
    expect(GuildTagSchema.parse(' dawn ')).toBe('DAWN');
  });

  it.each(['ab', 'x'.repeat(25), 'two  spaces', '<b>hi</b>', 'line\nbreak'])('refuses the name %j', (name) => {
    expect(GuildNameSchema.safeParse(name).success).toBe(false);
  });

  it.each(['A', 'TOOBIG', 'A B', '[X]'])('refuses the tag %j', (tag) => {
    expect(GuildTagSchema.safeParse(tag).success).toBe(false);
  });

  it('applies to the guild_create intent', () => {
    expect(ClientIntentSchema.parse({ type: 'guild_create', name: 'Dawn Wardens', tag: 'dawn' })).toEqual({ type: 'guild_create', name: 'Dawn Wardens', tag: 'DAWN' });
    expect(ClientIntentSchema.safeParse({ type: 'guild_create', name: '<b>', tag: 'dawn' }).success).toBe(false);
  });
});

describe('block and report intents', () => {
  const characterId = '00000000-0000-4000-8000-000000000001';

  it('accepts a report and drops evidence sent by the client', () => {
    const parsed = ClientIntentSchema.parse({ type: 'report_player', characterId, reason: 'spam', evidence: [{ text: 'fake' }] });
    expect(parsed).toEqual({ type: 'report_player', characterId, reason: 'spam', note: '' });
  });

  it('rejects an unknown reason, a long note and a bad id', () => {
    const report = { type: 'report_player', characterId, reason: 'spam', note: 'x'.repeat(REPORT_NOTE_MAX) };
    expect(ClientIntentSchema.safeParse(report).success).toBe(true);
    expect(ClientIntentSchema.safeParse({ ...report, note: report.note + 'x' }).success).toBe(false);
    expect(ClientIntentSchema.safeParse({ ...report, reason: 'boring' }).success).toBe(false);
    expect(ClientIntentSchema.safeParse({ type: 'block_player', characterId: 'someone' }).success).toBe(false);
  });
});

describe('character names', () => {
  it.each(['Al', 'Hero_1A2B3C', 'LoadBot_00', 'Hidden Hero', 'Tobias', 'Systematic'])('accepts %j', (name) => {
    expect(CharacterNameSchema.parse(name)).toBe(name);
  });

  it.each(['A', 'x'.repeat(25), 'Two  Spaces', 'Line\nBreak', 'Ad\u{200b}min', '\u{410}lice', '\u{c1}nh', '<b>'])('refuses %j', (name) => {
    expect(CharacterNameSchema.safeParse(name).success).toBe(false);
  });

  it.each(['System', 'ADMIN', 'Game_Master', '_moderator_', 'To Alice'])('reserves %j', (name) => {
    expect(CharacterNameSchema.safeParse(name).success).toBe(false);
  });
});
