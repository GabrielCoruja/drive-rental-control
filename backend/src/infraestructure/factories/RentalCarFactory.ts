import RentalCarController from '../controllers/RentalCarController';
import RentalCarUseCase from '../../domain/usecase/RentalCarUseCase';
import {
  carRepository, driverRepository, outbox, rentalRepository, unitOfWork,
} from './shared';

const rentalCarUseCase = new RentalCarUseCase(
  rentalRepository, carRepository, driverRepository, unitOfWork, outbox,
);
const controller = new RentalCarController(rentalCarUseCase);

export default controller;
