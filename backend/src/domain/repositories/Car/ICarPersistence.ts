import Car from '../../entities/Car';
import type { CarCategory } from '../../events/GarageEvents';

export type CarFilter = {
  brand?: string;
  color?: string;
};

export type CarInput = {
  licensePlateId: string;
  name: string;
  brand: string;
  color: string;
  category?: CarCategory;
  odometerKm?: number;
};

export type FleetChange = {
  odometerKm?: number;
  nextMaintenanceKm?: number;
  maintenanceOrder?: number | null;
};

interface ICarPersistence {
  save(car: CarInput): Promise<Car>;
  update(id: string, car: Partial<CarInput>): Promise<Car | null>;
  updateFleet(id: string, change: FleetChange): Promise<void>;
  delete(id: string): Promise<void | null>;
  getById(id: string): Promise<Car | null>;
  /** Lê o carro e segura a linha até o fim da transação. */
  getForUpdate(id: string): Promise<Car | null>;
  getAll(): Promise<Car[]>;
  getAllByColorOrBrand(carFilter: CarFilter): Promise<Car[]>;
  /** Carros sem reserva na data, do que tem mais quilômetros até a revisão ao que tem menos. */
  getFreeOn(date: string, category: CarCategory | null): Promise<Car[]>;
}

export default ICarPersistence;
