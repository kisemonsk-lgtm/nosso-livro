export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Todo caminho de token inválido, expirado, apagado ou inexistente devolve
 * exatamente este erro. Mesma mensagem, mesmo status, mesmos headers.
 */
export class NotFoundError extends AppError {
  constructor() {
    super(404, 'not_found', 'Não encontrado.');
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends AppError {
  constructor(details?: unknown) {
    super(422, 'validation_error', 'Dados inválidos.', details);
    this.name = 'ValidationError';
  }
}

export class ConflictError extends AppError {
  constructor(code = 'conflict', message = 'Conflito de estado.', details?: unknown) {
    super(409, code, message, details);
    this.name = 'ConflictError';
  }
}

export class TooManyRequestsError extends AppError {
  readonly retryAfterSeconds: number;

  constructor(
    retryAfterSeconds: number,
    code = 'rate_limited',
    message = 'Muitas tentativas. Tente de novo em instantes.',
  ) {
    super(429, code, message);
    this.name = 'TooManyRequestsError';
    this.retryAfterSeconds = Math.max(1, Math.ceil(retryAfterSeconds));
  }
}

export class PayloadTooLargeError extends AppError {
  constructor() {
    super(413, 'payload_too_large', 'Conteúdo grande demais.');
    this.name = 'PayloadTooLargeError';
  }
}

export class ServiceUnavailableError extends AppError {
  constructor() {
    super(503, 'service_unavailable', 'Serviço temporariamente indisponível.');
    this.name = 'ServiceUnavailableError';
  }
}
