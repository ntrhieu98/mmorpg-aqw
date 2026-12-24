import { REPORT_EVIDENCE_MAX, type ChatEvidence } from '@aethelore/shared';

const MAX_LINES = 100;
const MAX_AGE_MS = 30 * 60_000;

interface Heard {
  fromId: string;
  at: number;
  line: ChatEvidence;
}

/**
 * The chat each player really received, so a report never relies on what the client claims.
 * shortcut: kept in this process only and lost on restart, move to Redis when rooms run on more than one server.
 */
export class ChatEvidenceStore {
  /** Ordered by each receiver's latest line, so idle receivers are at the front. */
  private readonly byReceiver = new Map<string, Heard[]>();

  get receivers(): number {
    return this.byReceiver.size;
  }

  record(receiverId: string, fromId: string, line: ChatEvidence, now = Date.now()): void {
    const heard = this.byReceiver.get(receiverId) ?? [];
    heard.push({ fromId, at: now, line });
    while (heard.length > MAX_LINES || heard[0]!.at <= now - MAX_AGE_MS) heard.shift();
    this.byReceiver.delete(receiverId);
    this.byReceiver.set(receiverId, heard);
    for (const [id, lines] of this.byReceiver) {
      if (lines.at(-1)!.at > now - MAX_AGE_MS) break;
      this.byReceiver.delete(id);
    }
  }

  /** The latest lines `receiverId` got from `fromId`, oldest first. */
  from(receiverId: string, fromId: string, now = Date.now()): ChatEvidence[] {
    return (this.byReceiver.get(receiverId) ?? [])
      .filter((h) => h.fromId === fromId && h.at > now - MAX_AGE_MS)
      .slice(-REPORT_EVIDENCE_MAX)
      .map((h) => h.line);
  }
}

export const chatEvidence = new ChatEvidenceStore();
