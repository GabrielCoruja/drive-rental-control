import RentalCar from '../../entities/RentalCar';

export type NewRental = {
  licensePlateId: string;
  driverId: number;
  description: string;
};

export type DriverHistory = {
  id: number;
  fullname: string;
  email: string;
  rentalCars: unknown[];
};

interface IRentalCarPersistence {
  save(rental: NewRental): Promise<RentalCar>;
  finish(id: number, distanceKm: number): Promise<RentalCar>;
  getOpenByDriver(driverId: number): Promise<RentalCar | null>;
  getRecent(limit: number): Promise<RentalCar[]>;
  getDriverHistory(driverId: number): Promise<DriverHistory | null>;
}

export default IRentalCarPersistence;
