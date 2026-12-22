import ReservationController from '../controllers/ReservationController';
import ReservationUseCase from '../../domain/usecase/ReservationUseCase';
import { carRepository, outbox, reservationRepository } from './shared';

export const reservationUseCase = new ReservationUseCase(
  reservationRepository, carRepository, outbox,
);
const controller = new ReservationController(reservationUseCase);

export default controller;
