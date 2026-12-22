import RentalCar from '../../entities/RentalCar';
import IRentalCarPersistence, { DriverHistory, NewRental } from './IRentalCarPersistence';

class RentalCarRepository {
  constructor(private iRentalCarPersistence: IRentalCarPersistence) { }

  async create(rental: NewRental): Promise<RentalCar> {
    return this.iRentalCarPersistence.save(rental);
  }

  async finish(id: number, distanceKm: number): Promise<RentalCar> {
    return this.iRentalCarPersistence.finish(id, distanceKm);
  }

  async getOpenByDriver(driverId: number): Promise<RentalCar | null> {
    return this.iRentalCarPersistence.getOpenByDriver(driverId);
  }

  async getRecent(limit: number): Promise<RentalCar[]> {
    return this.iRentalCarPersistence.getRecent(limit);
  }

  async getDriverHistory(driverId: number): Promise<DriverHistory | null> {
    return this.iRentalCarPersistence.getDriverHistory(driverId);
  }
}

export default RentalCarRepository;
