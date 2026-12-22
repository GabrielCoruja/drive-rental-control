import CarController from '../controllers/CarController';
import CarUseCase from '../../domain/usecase/CarUseCase';
import { carRepository } from './shared';

const controller = new CarController(new CarUseCase(carRepository));

export default controller;
