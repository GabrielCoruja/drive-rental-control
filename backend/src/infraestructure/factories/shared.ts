import CarRepository from '../../domain/repositories/Car/CarRepository';
import DriverRepository from '../../domain/repositories/Driver/DriverRepository';
import RentalCarRepository from '../../domain/repositories/RentalCar/RentalCarRepository';
import ReservationRepository from '../../domain/repositories/Reservation/ReservationRepository';
import Outbox from '../messaging/Outbox';
import CarPersistence from '../persistence/CarPersistence';
import db from '../persistence/database/models';
import CarModel from '../persistence/database/models/CarModel';
import DriverModel from '../persistence/database/models/DriverModel';
import { OutboxModel } from '../persistence/database/models/MessageModels';
import RentalModel from '../persistence/database/models/RentalModel';
import ReservationModel from '../persistence/database/models/ReservationModel';
import DriverPersistence from '../persistence/DriverPersistence';
import RentalCarPersistence from '../persistence/RentalCarPersistence';
import ReservationPersistence from '../persistence/ReservationPersistence';
import UnitOfWork from '../persistence/UnitOfWork';
import ChangeNotifier from '../stream/ChangeNotifier';

/** Peças que mais de um caso de uso compartilha. */
export const changes = new ChangeNotifier();
export const unitOfWork = new UnitOfWork(db, () => changes.notify());
export const outbox = new Outbox(OutboxModel);

export const carRepository = new CarRepository(
  new CarPersistence(CarModel, RentalModel, ReservationModel, DriverModel),
);
export const driverRepository = new DriverRepository(new DriverPersistence(DriverModel));
export const rentalRepository = new RentalCarRepository(
  new RentalCarPersistence(RentalModel, DriverModel, CarModel),
);
export const reservationRepository = new ReservationRepository(
  new ReservationPersistence(ReservationModel, CarModel),
);
