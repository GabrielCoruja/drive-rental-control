import { Request, Response, NextFunction } from 'express';
import {
  ForeignKeyConstraintError, UniqueConstraintError, ValidationError,
} from 'sequelize';
import ICustomError from './ICustomError';

type Answer = { status: number; message: string };

class ErrorHandler {
  public static handleError(err: ICustomError, _req: Request, res: Response, _next: NextFunction) {
    const { status, message } = ErrorHandler.translate(err);

    if (status >= 500) console.error(err);

    res.status(status).json({ message });
  }

  /** Erros do banco viram respostas que o cliente entende. O detalhe interno fica só no log. */
  private static translate(err: ICustomError): Answer {
    if (err instanceof UniqueConstraintError) {
      return { status: 409, message: 'Record already exists' };
    }
    if (err instanceof ValidationError) return { status: 400, message: err.errors[0].message };
    if (err instanceof ForeignKeyConstraintError) {
      return { status: 409, message: 'Record is linked to rentals and cannot be removed' };
    }
    return ErrorHandler.fromStatus(err);
  }

  private static fromStatus(err: ICustomError): Answer {
    const status = err.statusCode ?? err.status ?? 500;
    return { status, message: status < 500 ? err.message : 'Something went wrong' };
  }
}

export default ErrorHandler;
