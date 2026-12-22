import { Request, Response } from 'express';
import ReservationUseCase from '../../domain/usecase/ReservationUseCase';
import StatusCode from '../enum/statusCode';

class ReservationController {
  constructor(private reservationUseCase: ReservationUseCase) { }

  async getAll(_req: Request, res: Response): Promise<Response> {
    return res.status(StatusCode.OK).json(await this.reservationUseCase.getAll());
  }
}

export default ReservationController;
