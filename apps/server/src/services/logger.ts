// Zero-dependency structured JSON logger for authoritative server observability.
export type LogLevel = 'info' | 'warn' | 'error';

export class StructuredLogger {
  constructor(
    private readonly service = 'aethelore-server',
    private readonly silent = false,
  ) {}

  log(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
    if (this.silent) return;
    const entry = {
      ts: new Date().toISOString(),
      level,
      service: this.service,
      event,
      ...fields,
    };
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  }

  info(event: string, fields?: Record<string, unknown>): void {
    this.log('info', event, fields);
  }

  warn(event: string, fields?: Record<string, unknown>): void {
    this.log('warn', event, fields);
  }

  error(event: string, fields?: Record<string, unknown>): void {
    this.log('error', event, fields);
  }
}
