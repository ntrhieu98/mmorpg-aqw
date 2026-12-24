export class EconomyError extends Error {
  constructor(
    public readonly code:
      | 'ACCOUNT_NOT_FOUND'
      | 'CHARACTER_NOT_FOUND'
      | 'USERNAME_TAKEN'
      | 'EMAIL_TAKEN'
      | 'NAME_TAKEN'
      | 'INVALID_CREDENTIALS'
      | 'ALREADY_UPGRADED'
      | 'INSUFFICIENT_FUNDS'
      | 'INSUFFICIENT_ITEMS'
      | 'DUPLICATE_UNIQUE_ITEM'
      | 'BAG_FULL'
      | 'BANK_FULL'
      | 'INVALID_QUANTITY'
      | 'MAX_STACK_EXCEEDED'
      | 'TARGET_NOT_FOUND'
      | 'CANNOT_TARGET_SELF'
      | 'ALREADY_FRIENDS'
      | 'REQUEST_PENDING'
      | 'REQUEST_NOT_FOUND'
      | 'NOT_FRIENDS'
      | 'FRIENDS_FULL'
      | 'PENDING_FULL'
      | 'GUILD_NAME_TAKEN'
      | 'GUILD_TAG_TAKEN'
      | 'ALREADY_IN_GUILD'
      | 'NOT_IN_GUILD'
      | 'GUILD_FULL'
      | 'INVITE_NOT_FOUND'
      | 'GUILD_FORBIDDEN'
      | 'LEADER_CANNOT_LEAVE'
      | 'CANNOT_SEND'
      | 'TARGET_BLOCKED'
      | 'BLOCKED_FULL'
      | 'ALREADY_REPORTED'
      | 'REPORT_LIMIT',
    message: string,
  ) {
    super(message);
    this.name = 'EconomyError';
  }
}
