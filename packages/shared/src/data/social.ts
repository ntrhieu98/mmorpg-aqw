// Friends and guild rules. The server enforces them; the client only uses them to show or hide buttons.
import { z } from 'zod';

export const MAX_FRIENDS = 100;
/** Unanswered requests or invites one character can have waiting, counted separately for received and sent. */
export const MAX_PENDING_REQUESTS = 50;
export const MAX_GUILD_MEMBERS = 50;
export const GUILD_MIN_LEVEL = 10;
export const GUILD_CREATE_GOLD = 5_000;

export const MAX_BLOCKED = 100;
export const REPORT_REASONS = ['spam', 'harassment', 'cheating', 'offensive_name', 'other'] as const;
export const REPORT_NOTE_MAX = 500;
/** Chat lines the server attaches to a report. */
export const REPORT_EVIDENCE_MAX = 10;
/** Reports one character can make in 24 hours; the same player only once in that time. */
export const REPORTS_PER_DAY = 10;
export const REPORT_RETENTION_DAYS = 90;

/** Names that would pass for a message from the game or its staff. Spaces and underscores do not make a difference. */
const RESERVED_NAMES = ['system', 'server', 'admin', 'administrator', 'moderator', 'gm', 'gamemaster'];

/** Checked when a character is created, so older names stay valid. */
export const CharacterNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(24)
  .regex(/^[A-Za-z0-9_]+(?: [A-Za-z0-9_]+)*$/, 'Use letters, digits, underscores and single spaces')
  // The chat shows a whisper you sent as coming from "To <name>"
  .refine((name) => !/^to /i.test(name) && !RESERVED_NAMES.includes(name.toLowerCase().replace(/[ _]/g, '')), 'That name is reserved');
export const GuildNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(24)
  .regex(/^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/, 'Use letters, digits and single spaces');
export const GuildTagSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,5}$/, 'Use 2 to 5 letters or digits');

export type ReportReason = (typeof REPORT_REASONS)[number];
export type GuildRole = 'leader' | 'officer' | 'member';
export type GuildMemberAction = 'kick' | 'promote' | 'demote' | 'transfer';

export const canInviteToGuild = (role: GuildRole) => role !== 'member';

/** Whether `actor` may do `action` to another member who has the role `target`. */
export function canManageMember(actor: GuildRole, action: GuildMemberAction, target: GuildRole): boolean {
  if (target === 'leader') return false;
  if (actor === 'officer') return action === 'kick' && target === 'member';
  if (actor !== 'leader') return false;
  if (action === 'promote') return target === 'member';
  if (action === 'demote') return target === 'officer';
  return true;
}

export interface SocialPerson {
  characterId: string;
  name: string;
  level: number;
}

export interface GuildMemberInfo extends SocialPerson {
  role: GuildRole;
}

export interface GuildInfo {
  id: string;
  name: string;
  tag: string;
  myRole: GuildRole;
  members: GuildMemberInfo[];
}

export interface GuildInviteInfo {
  guildId: string;
  name: string;
  tag: string;
  invitedBy: string;
}

/** Everything the database knows about one character's friends and guild. */
export interface SocialData {
  friends: SocialPerson[];
  incoming: SocialPerson[];
  outgoing: SocialPerson[];
  guild: GuildInfo | null;
  guildInvites: GuildInviteInfo[];
  /** Players this character blocked. Who blocked this character is never sent: they must not find out. */
  blocked: SocialPerson[];
}

/** The `chat_message` message. */
export interface ChatMessagePayload {
  channel: 'zone' | 'party' | 'guild' | 'whisper' | 'emote' | 'system';
  from: string;
  /** Character id of the player who wrote it. Absent on system lines and on the "To X" copy of a sent whisper. */
  fromId?: string;
  text: string;
  sentAt?: number;
}

/** A chat line kept with a report. */
export interface ChatEvidence {
  channel: ChatMessagePayload['channel'];
  text: string;
  sentAt: number;
}

/** The `social_sync` message: `online` maps the characterId of each online friend or guild member to their map id. */
export interface SocialSyncPayload extends SocialData {
  online: Record<string, string>;
}
