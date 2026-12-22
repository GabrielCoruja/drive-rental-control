import Car, { isReservedFor, statusOf } from '../entities/Car';
import type Driver from '../entities/Driver';
import RentalCar from '../entities/RentalCar';
import DomainError, { NotFoundError } from '../errors/DomainError';
import type { IEventPublisher } from '../events/GarageEvents';
import CarRepository from '../repositories/Car/CarRepository';
import DriverRepository from '../repositories/Driver/DriverRepository';
import IUnitOfWork from '../repositories/IUnitOfWork';
import type { DriverHistory, NewRental } from '../repositories/RentalCar/IRentalCarPersistence';
import RentalCarRepository from '../repositories/RentalCar/RentalCarRepository';

const MAX_DISTANCE_KM = 5000;
const DRIVER_NOT_FOUND = 'Driver not found';
const today = () => new Date().toISOString().slice(0, 10);

class RentalCarUseCase {
  constructor(
    private rentals: RentalCarRepository,
    private cars: CarRepository,
    private drivers: DriverRepository,
    private unitOfWork: IUnitOfWork,
    private events: IEventPublisher,
  ) {}

  /** Entrega a chave: um carro por motorista e um motorista por carro. */
  public async create(rental: NewRental): Promise<RentalCar> {
    return this.unitOfWork.run(async () => {
      // As duas linhas ficam presas até o fim: dois pedidos ao mesmo tempo não levam o mesmo carro.
      const car = await this.cars.getForUpdate(rental.licensePlateId);
      if (!car) throw new NotFoundError('Car not found');
      const driver = await this.drivers.getForUpdate(rental.driverId);
      if (!driver) throw new NotFoundError(DRIVER_NOT_FOUND);

      await this.checkAvailability(car, driver);
      const started = await this.rentals.create(rental);
      await this.events.publish('rental.started', {
        rentalId: started.id,
        licensePlateId: car.licensePlateId,
        carName: car.name,
        driverId: driver.id,
        driverName: driver.fullname,
        startedAt: started.startDate.toISOString(),
      });
      return started;
    });
  }

  /** Recebe o carro de volta, soma a quilometragem e avisa a Oficina. */
  public async finish(driverId: number, distanceKm: number): Promise<RentalCar> {
    if (!Number.isInteger(distanceKm) || distanceKm < 0 || distanceKm > MAX_DISTANCE_KM) {
      throw new DomainError(`distanceKm must be a whole number from 0 to ${MAX_DISTANCE_KM}`);
    }

    return this.unitOfWork.run(async () => {
      if (!await this.drivers.getForUpdate(driverId)) throw new NotFoundError(DRIVER_NOT_FOUND);
      const open = await this.rentals.getOpenByDriver(driverId);
      if (!open) throw new NotFoundError('Driver has no car in use');

      const car = await this.cars.getForUpdate(open.licensePlateId) as Car;
      const odometerKm = car.odometerKm + distanceKm;
      const finished = await this.rentals.finish(open.id, distanceKm);
      await this.cars.updateFleet(car.licensePlateId, { odometerKm });
      await this.events.publish('rental.finished', {
        rentalId: open.id,
        licensePlateId: car.licensePlateId,
        carName: car.name,
        distanceKm,
        odometerKm,
        finishedAt: (finished.endDate as Date).toISOString(),
      });
      return finished;
    });
  }

  public async getRecent(): Promise<RentalCar[]> {
    return this.rentals.getRecent(50);
  }

  public async getDriverHistory(driverId: number): Promise<DriverHistory> {
    const history = await this.rentals.getDriverHistory(driverId);
    if (!history) throw new NotFoundError(DRIVER_NOT_FOUND);
    return history;
  }

  private async checkAvailability(car: Car, driver: Driver): Promise<void> {
    if (car.currentRental || await this.rentals.getOpenByDriver(driver.id)) {
      throw new DomainError('Car or Driver already in use');
    }
    if (statusOf(car) === 'maintenance') throw new DomainError('Car is in maintenance');
    if (isReservedFor(car, today())) throw new DomainError('Car is reserved for today');
  }
}

export default RentalCarUseCase;
