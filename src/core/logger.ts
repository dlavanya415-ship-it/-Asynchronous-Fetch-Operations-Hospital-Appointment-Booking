import { BookingAppError, isBookingAppError } from './errors.ts';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface DiagnosticLogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  component: string;
  message: string;
  context?: Record<string, unknown>;
  errorCode?: string;
}

const LOG_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface DiagnosticLoggerOptions {
  level?: LogLevel;
  maxEntries?: number;
  silentConsole?: boolean;
}

export class DiagnosticLogger {
  private level: LogLevel;
  private readonly maxEntries: number;
  private readonly silentConsole: boolean;
  private entries: DiagnosticLogEntry[] = [];
  private sequence = 0;

  constructor(options: DiagnosticLoggerOptions = {}) {
    this.level = options.level ?? 'info';
    this.maxEntries = Math.max(10, Math.min(1000, options.maxEntries ?? 200));
    this.silentConsole = options.silentConsole ?? false;
  }

  public setLevel(level: LogLevel): void {
    this.level = level;
  }

  public getLevel(): LogLevel {
    return this.level;
  }

  public debug(component: string, message: string, context?: Record<string, unknown>): DiagnosticLogEntry | null {
    return this.record('debug', component, message, context);
  }

  public info(component: string, message: string, context?: Record<string, unknown>): DiagnosticLogEntry | null {
    return this.record('info', component, message, context);
  }

  public warn(component: string, message: string, context?: Record<string, unknown>): DiagnosticLogEntry | null {
    return this.record('warn', component, message, context);
  }

  public error(
    component: string,
    message: string,
    error?: unknown,
    context?: Record<string, unknown>
  ): DiagnosticLogEntry | null {
    const mergedContext: Record<string, unknown> = { ...(context ?? {}) };
    let errorCode: string | undefined;

    if (isBookingAppError(error)) {
      errorCode = error.code;
      mergedContext.statusCode = error.statusCode;
      mergedContext.errorMessage = error.message;
      if (Object.keys(error.context).length > 0) {
        mergedContext.errorContext = error.context;
      }
    } else if (error instanceof Error) {
      mergedContext.errorMessage = error.message;
      mergedContext.errorName = error.name;
    } else if (error !== undefined) {
      mergedContext.rawError = String(error);
    }

    return this.record('error', component, message, mergedContext, errorCode);
  }

  public getEntries(limit = 50): DiagnosticLogEntry[] {
    const safeLimit = Math.max(1, Math.min(this.maxEntries, limit));
    return this.entries.slice(-safeLimit).reverse();
  }

  public clear(): void {
    this.entries = [];
  }

  private record(
    level: LogLevel,
    component: string,
    message: string,
    context?: Record<string, unknown>,
    errorCode?: string
  ): DiagnosticLogEntry | null {
    if (LOG_PRIORITY[level] < LOG_PRIORITY[this.level]) {
      return null;
    }

    this.sequence += 1;
    const entry: DiagnosticLogEntry = {
      id: `log_${Date.now()}_${this.sequence}`,
      timestamp: new Date().toISOString(),
      level,
      component,
      message,
      context,
      errorCode,
    };

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }

    if (!this.silentConsole && typeof console !== 'undefined') {
      const serialized = JSON.stringify({
        ts: entry.timestamp,
        level: entry.level,
        component: entry.component,
        msg: entry.message,
        ...(entry.errorCode ? { code: entry.errorCode } : {}),
        ...(entry.context && Object.keys(entry.context).length > 0 ? { ctx: entry.context } : {}),
      });
      if (level === 'error') {
        console.error(serialized);
      } else if (level === 'warn') {
        console.warn(serialized);
      } else if (level === 'debug') {
        console.debug(serialized);
      } else {
        console.info(serialized);
      }
    }

    return entry;
  }
}

export function createDiagnosticLogger(options?: DiagnosticLoggerOptions): DiagnosticLogger {
  return new DiagnosticLogger(options);
}

export type { BookingAppError };
