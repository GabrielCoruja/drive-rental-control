import type { CarCategory } from '../events/GarageEvents';

export type CarStatus = 'available' | 'rented' | 'maintenance';

interface Car {
  licensePlateId: string;
  name: string;
  brand: string;
  color: string;
  category: CarCategory;
  odometerKm: number;
  nextMaintenanceKm: number;
  /** Número da revisão aberta na Oficina, se houver. */
  maintenanceOrder: number | null;
  currentRental: {
    id: number; driverId: number; driverName: string; startDate: Date; description: string;
  } | null;
  reservations: { id: number; date: string; eventName: string; attendeeName: string }[];
}

/** Um carro alugado com revisão aberta continua na rua: a revisão começa quando ele voltar. */
export const statusOf = (car: Car): CarStatus => {
  if (car.currentRental) return 'rented';
  return car.maintenanceOrder ? 'maintenance' : 'available';
};

export const isReservedFor = (car: Car, date: string): boolean => (
  car.reservations.some((reservation) => reservation.date === date)
);

/** O que a API mostra: a situação no lugar do número interno da revisão. */
export const toPublicCar = ({ maintenanceOrder, ...car }: Car) => ({
  ...car, status: statusOf({ maintenanceOrder, ...car }),
});

export default Car;
