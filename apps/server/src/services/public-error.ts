import { EconomyError } from '@aethelore/db';

/** An error whose message is written for the player. Any other error may contain SQL or other internals. */
export class PublicError extends Error {}

export function publicMessage(err: unknown): string | null {
  return err instanceof PublicError || err instanceof EconomyError ? err.message : null;
}

/** For logs. Prefers the driver's own message: the query error around it includes the values sent to the database. */
export function internalCause(err: unknown): string {
  const cause = err instanceof Error && err.cause ? err.cause : err;
  return cause instanceof Error ? cause.message : String(cause);
}
