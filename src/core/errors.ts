export type BookingErrorCode =
  | 'VALIDATION_ERROR'
  | 'TIMEOUT_ERROR'
  | 'HTTP_ERROR'
  | 'NETWORK_ERROR'
  | 'MALFORMED_PAYLOAD'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'CONFIG_ERROR';

export interface BookingErrorOptions {
  code: BookingErrorCode;
  statusCode?: number;
  userMessage?: string;
  context?: Record<string, unknown>;
  fieldErrors?: Record<string, string>;
  cause?: unknown;
}

const DEFAULT_STATUS_BY_CODE: Record<BookingErrorCode, number> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TIMEOUT_ERROR: 504,
  HTTP_ERROR: 502,
  NETWORK_ERROR: 502,
  MALFORMED_PAYLOAD: 502,
  CONFIG_ERROR: 500,
};

export class BookingAppError extends Error {
  public readonly code: BookingErrorCode;
  public readonly statusCode: number;
  public readonly userMessage: string;
  public readonly context: Record<string, unknown>;
  public readonly fieldErrors: Record<string, string>;
  public readonly timestamp: string;

  constructor(message: string, options: BookingErrorOptions) {
    super(message);
    this.name = 'BookingAppError';
    this.code = options.code;
    this.statusCode = options.statusCode ?? DEFAULT_STATUS_BY_CODE[options.code];
    this.userMessage = options.userMessage ?? message;
    this.context = options.context ?? {};
    this.fieldErrors = options.fieldErrors ?? {};
    this.timestamp = new Date().toISOString();
    if (options.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
    Object.setPrototypeOf(this, BookingAppError.prototype);
  }

  public toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      statusCode: this.statusCode,
      message: this.message,
      userMessage: this.userMessage,
      fieldErrors: this.fieldErrors,
      context: this.context,
      timestamp: this.timestamp,
    };
  }
}

export function isBookingAppError(error: unknown): error is BookingAppError {
  return error instanceof BookingAppError;
}

export function normalizeToBookingError(
  error: unknown,
  fallbackMessage = 'An unexpected operational error occurred.'
): BookingAppError {
  if (isBookingAppError(error)) {
    return error;
  }
  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return new BookingAppError(error.message || 'Request aborted due to timeout.', {
        code: 'TIMEOUT_ERROR',
        statusCode: 504,
        userMessage: 'The external service took too long to respond. Please retry.',
        cause: error,
      });
    }
    return new BookingAppError(error.message || fallbackMessage, {
      code: 'NETWORK_ERROR',
      statusCode: 502,
      userMessage: fallbackMessage,
      cause: error,
    });
  }
  return new BookingAppError(fallbackMessage, {
    code: 'NETWORK_ERROR',
    statusCode: 502,
    userMessage: fallbackMessage,
    context: { rawError: String(error) },
  });
}
