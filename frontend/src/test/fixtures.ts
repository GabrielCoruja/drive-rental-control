import type { Car, Driver } from '../types';

export const maverick: Car = {
  licensePlateId: 'YZA-3456', name: 'Maverick', brand: 'Ford', color: 'blue', category: 'coupe',
  odometerKm: 39560, nextMaintenanceKm: 40000, status: 'available', currentRental: null, reservations: [],
};
export const kombi: Car = { ...maverick, licensePlateId: 'STU-5678', name: 'Kombi', category: 'van', color: 'red', odometerKm: 150240, nextMaintenanceKm: 150000, status: 'maintenance' };
export const opala: Car = {
  ...maverick, licensePlateId: 'DEF-5678', name: 'Opala', color: 'gray', odometerKm: 71640, nextMaintenanceKm: 80000, status: 'rented',
  currentRental: { id: 5, driverId: 2, driverName: 'João Nascimento', startDate: new Date(Date.now() - 48 * 3_600_000).toISOString(), description: 'job' },
};
export const drivers: Driver[] = [
  { id: 2, fullname: 'João Nascimento', email: 'joao@email.com' },
  { id: 3, fullname: 'Maria Silva', email: 'maria@email.com' },
];
