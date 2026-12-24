import { describe, expect, it } from 'vitest';
import { ChatEvidenceStore } from './chat-evidence.js';

const MINUTE = 60_000;
const line = (text: string) => ({ channel: 'zone' as const, text, sentAt: 1 });
const texts = (store: ChatEvidenceStore, now: number, from = 'bad') => store.from('me', from, now).map((l) => l.text);

describe('chat evidence', () => {
  it('returns the latest 10 lines of the asked player, oldest first', () => {
    const store = new ChatEvidenceStore();
    for (let i = 1; i <= 12; i++) store.record('me', 'bad', line(`bad ${i}`), i);
    store.record('me', 'other', line('other'), 13);

    expect(texts(store, 14)).toEqual(Array.from({ length: 10 }, (_, i) => `bad ${i + 3}`));
    expect(store.from('someone else', 'bad', 14)).toEqual([]);
  });

  it('keeps only the last 100 lines of a receiver', () => {
    const store = new ChatEvidenceStore();
    store.record('me', 'bad', line('first'), 0);
    for (let i = 0; i < 100; i++) store.record('me', 'other', line('noise'), 1);

    expect(texts(store, 2)).toEqual([]);
  });

  it('drops lines older than 30 minutes and forgets idle receivers', () => {
    const store = new ChatEvidenceStore();
    store.record('idle', 'bad', line('old'), 0);
    store.record('me', 'bad', line('old'), 0);
    store.record('me', 'bad', line('new'), 20 * MINUTE);

    expect(texts(store, 31 * MINUTE)).toEqual(['new']);
    store.record('third', 'bad', line('x'), 31 * MINUTE);
    expect(store.receivers).toBe(2);
  });
});
