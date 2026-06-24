import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

export type AppLogWriter = {
  info: (event: string, details?: Record<string, unknown>) => Promise<void>;
  error: (event: string, details: Record<string, unknown>, error: unknown) => Promise<void>;
};

function errorDetails(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { error };

  const extra = error as Error & {
    code?: unknown;
    path?: unknown;
    dest?: unknown;
    syscall?: unknown;
    errno?: unknown;
  };

  return {
    name: error.name,
    message: error.message,
    code: extra.code,
    path: extra.path,
    dest: extra.dest,
    syscall: extra.syscall,
    errno: extra.errno,
    stack: error.stack
  };
}

export class AppLogger implements AppLogWriter {
  constructor(private readonly dataDir: string) {}

  async info(event: string, details: Record<string, unknown> = {}): Promise<void> {
    await this.write('info', event, details);
  }

  async error(event: string, details: Record<string, unknown>, error: unknown): Promise<void> {
    await this.write('error', event, { ...details, error: errorDetails(error) });
  }

  private async write(level: 'info' | 'error', event: string, details: Record<string, unknown>): Promise<void> {
    const logDir = join(this.dataDir, 'logs');
    await mkdir(logDir, { recursive: true });
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      event,
      details
    };
    await appendFile(join(logDir, 'app.log'), `${JSON.stringify(entry)}\n`, 'utf8');
  }
}
