import { PublicError } from './public-error.js';

/**
 * Allows one live session per character; the newest join wins.
 * shortcut: tracked per process, move to a Redis lock before running several game servers on one database.
 */
export class CharacterSession {
  private static readonly active = new Map<string, CharacterSession>();

  /** Must save the character and then call release(); set once the player is in the zone. */
  onEvicted: (() => void) | null = null;
  private evicted = false;
  private readonly released: Promise<void>;
  private resolveReleased!: () => void;

  constructor(private readonly characterId: string) {
    this.released = new Promise((resolve) => {
      this.resolveReleased = resolve;
    });
  }

  /** Ends the previous session and waits until its progress is saved, so it is safe to load the character. */
  async claim(): Promise<void> {
    const previous = CharacterSession.active.get(this.characterId);
    CharacterSession.active.set(this.characterId, this);
    if (previous) {
      previous.evicted = true;
      previous.onEvicted?.();
      await previous.released;
    }
    this.assertCurrent();
  }

  /** A newer join can arrive during any await between claim() and entering the zone. */
  assertCurrent(): void {
    if (this.evicted) throw new PublicError('Character joined from another session');
  }

  release(): void {
    if (CharacterSession.active.get(this.characterId) === this) CharacterSession.active.delete(this.characterId);
    this.resolveReleased();
  }
}
