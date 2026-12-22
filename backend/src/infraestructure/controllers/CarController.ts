import { Request, Response } from 'express';
import { toPublicCar } from '../../domain/entities/Car';
import CarUseCase from '../../domain/usecase/CarUseCase';
import StatusCode from '../enum/statusCode';

class CarController {
  private messageCarNotFound = 'Car not found';

  constructor(private carUseCase: CarUseCase) { }

  async create(req: Request, res: Response): Promise<Response> {
    const car = await this.carUseCase.create(this.readBody(req));

    return res.status(StatusCode.CREATED).json(toPublicCar(car));
  }

  async update(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };

    const car = await this.carUseCase.update(id, this.readBody(req));

    if (!car) return res.status(StatusCode.NOT_FOUND).json({ message: this.messageCarNotFound });

    return res.status(StatusCode.OK).json(toPublicCar(car));
  }

  async delete(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };

    const deleteCar = await this.carUseCase.delete(id);
    if (deleteCar === null) {
      return res.status(StatusCode.NOT_FOUND).json({ message: this.messageCarNotFound });
    }

    return res.status(StatusCode.NO_CONTENT).end();
  }

  async getAll(req: Request, res: Response): Promise<Response> {
    const { color, brand } = req.query;
    const cars = await this.carUseCase.getAll(color as string, brand as string);

    return res.status(StatusCode.OK).json(cars.map(toPublicCar));
  }

  async getById(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };

    const car = await this.carUseCase.getById(id);
    if (!car) return res.status(StatusCode.NOT_FOUND).json({ message: this.messageCarNotFound });

    return res.status(StatusCode.OK).json(toPublicCar(car));
  }

  private readBody(req: Request) {
    const { licensePlateId, name, brand, color, category, odometerKm } = req.body ?? {};
    return { licensePlateId, name, brand, color, category, odometerKm };
  }
}

export default CarController;
