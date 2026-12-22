export type Category = 'compact' | 'sedan' | 'coupe' | 'van' | 'round';
export type CarStatus = 'available' | 'rented' | 'maintenance';

export interface CarReservation {
  id: number | string;
  date: string;
  eventName: string;
  attendeeName: string;
}

export interface Car {
  licensePlateId: string;
  name: string;
  brand: string;
  color: string;
  category: Category;
  odometerKm: number;
  nextMaintenanceKm: number;
  status: CarStatus;
  currentRental: { id: number; driverId: number; driverName: string; startDate: string; description: string } | null;
  reservations: CarReservation[];
}

export interface Driver {
  id: number;
  fullname: string;
  email: string;
}

export interface Rental {
  id: number;
  licensePlateId: string;
  carName: string;
  driverId: number;
  driverName: string;
  startDate: string;
  endDate: string | null;
  distanceKm: number | null;
  description: string;
}

export interface Reservation extends CarReservation {
  licensePlateId: string;
  carName: string;
}
