import Car from '../../entities/Car';
import type { CarCategory } from '../../events/GarageEvents';
import ICarPersistence, { CarFilter, CarInput, FleetChange } from './ICarPersistence';

class CarRepository {
  constructor(private iCarPersistence: ICarPersistence) { }

  async create(car: CarInput): Promise<Car> {
    return this.iCarPersistence.save(car);
  }

  async update(id: string, car: Partial<CarInput>): Promise<Car | null> {
    return this.iCarPersistence.update(id, car);
  }

  async updateFleet(id: string, change: FleetChange): Promise<void> {
    return this.iCarPersistence.updateFleet(id, change);
  }

  async delete(id: string): Promise<void | null> {
    return this.iCarPersistence.delete(id);
  }

  async getById(id: string): Promise<Car | null> {
    return this.iCarPersistence.getById(id);
  }

  async getForUpdate(id: string): Promise<Car | null> {
    return this.iCarPersistence.getForUpdate(id);
  }

  async getAll(): Promise<Car[]> {
    return this.iCarPersistence.getAll();
  }

  async getAllByColorOrBrand(carFilter: CarFilter): Promise<Car[]> {
    return this.iCarPersistence.getAllByColorOrBrand(carFilter);
  }

  async getFreeOn(date: string, category: CarCategory | null): Promise<Car[]> {
    return this.iCarPersistence.getFreeOn(date, category);
  }
}

export default CarRepository;
