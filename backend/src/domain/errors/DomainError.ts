/** Regra de negócio quebrada. O código HTTP acompanha o erro até o middleware. */
class DomainError extends Error {
  constructor(message: string, public readonly statusCode = 400) {
    super(message);
    this.name = 'DomainError';
  }
}

export class NotFoundError extends DomainError {
  constructor(message: string) {
    super(message, 404);
  }
}

export default DomainError;
