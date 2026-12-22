import Car from '../entities/Car';
import CarRepository from '../repositories/Car/CarRepository';
import type { CarInput } from '../repositories/Car/ICarPersistence';

class CarUseCase {
  constructor(private carRepository: CarRepository) { }

  public async create(car: CarInput): Promise<Car> {
    return this.carRepository.create(car);
  }

  public async getAll(color: string, brand: string): Promise<Car[]> {
    if (!color && !brand) return this.carRepository.getAll();

    const filter = { ...(color && { color }), ...(brand && { brand }) };
    return this.carRepository.getAllByColorOrBrand(filter);
  }

  public async getById(id: string): Promise<Car | null> {
    return this.carRepository.getById(id);
  }

  public async update(id: string, car: Partial<CarInput>): Promise<Car | null> {
    return this.carRepository.update(id, car);
  }

  public async delete(id: string): Promise<void | null> {
    return this.carRepository.delete(id);
  }
}

export default CarUseCase;
