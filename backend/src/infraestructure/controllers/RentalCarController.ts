import { Request, Response } from 'express';
import RentalCarUseCase from '../../domain/usecase/RentalCarUseCase';
import StatusCode from '../enum/statusCode';

class RentalCarController {
  constructor(private rentalCarUseCase: RentalCarUseCase) { }

  async create(req: Request, res: Response): Promise<Response> {
    const { licensePlateId, driverId, description } = req.body ?? {};

    const rental = await this.rentalCarUseCase.create({
      licensePlateId: String(licensePlateId), driverId: Number(driverId), description,
    });

    return res.status(StatusCode.CREATED).json(rental);
  }

  async update(req: Request, res: Response): Promise<Response> {
    const { driverId } = req.params as { driverId: string };
    const { distanceKm = 0 } = req.body ?? {};

    const rental = await this.rentalCarUseCase.finish(Number(driverId), Number(distanceKm));

    return res.status(StatusCode.OK).json(rental);
  }

  async getAll(_req: Request, res: Response): Promise<Response> {
    return res.status(StatusCode.OK).json(await this.rentalCarUseCase.getRecent());
  }

  async getByDriver(req: Request, res: Response): Promise<Response> {
    const { driverId } = req.params as { driverId: string };

    const history = await this.rentalCarUseCase.getDriverHistory(Number(driverId));

    return res.status(StatusCode.OK).json(history);
  }
}

export default RentalCarController;
