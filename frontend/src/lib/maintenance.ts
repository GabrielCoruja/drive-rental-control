import type { Car } from '../types';

const CELL_KM = 1000;

/** Quantas das dez células do raio-x ficam acesas: uma para cada 1.000 km até a revisão. */
export const cellsLeft = (car: Pick<Car, 'odometerKm' | 'nextMaintenanceKm'>) =>
  Math.max(0, Math.min(10, Math.ceil((car.nextMaintenanceKm - car.odometerKm) / CELL_KM)));
