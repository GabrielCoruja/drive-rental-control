import DriverController from '../controllers/DriverController';
import DriverUseCase from '../../domain/usecase/DriverUseCase';
import { driverRepository } from './shared';

const controller = new DriverController(new DriverUseCase(driverRepository));

export default controller;
