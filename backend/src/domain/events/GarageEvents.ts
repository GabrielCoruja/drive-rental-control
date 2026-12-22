/** O que cada mensagem carrega. O contrato completo está em contracts/garage-events.schema.json. */
export type CarCategory = 'compact' | 'sedan' | 'coupe' | 'van' | 'round';

export interface PublishedEvents {
  'rental.started': {
    rentalId: number; licensePlateId: string; carName: string;
    driverId: number; driverName: string; startedAt: string;
  };
  'rental.finished': {
    rentalId: number; licensePlateId: string; carName: string;
    distanceKm: number; odometerKm: number; finishedAt: string;
  };
  'car.reserved': { registrationId: string; licensePlateId: string; carName: string; date: string };
  'car.unavailable': { registrationId: string; date: string; reason: string };
}

export interface ConsumedEvents {
  'maintenance.opened': {
    serviceOrderId: number; licensePlateId: string; carName: string; odometerKm: number;
  };
  'maintenance.finished': {
    serviceOrderId: number; licensePlateId: string; odometerKm: number;
    nextAtKm: number; finishedAt: string;
  };
  'registration.created': {
    registrationId: string; eventId: number; eventName: string; date: string;
    attendeeName: string; needsCar: boolean; preferredCategory: CarCategory | null;
  };
  'registration.cancelled': { registrationId: string };
}

/** Publica um fato. A mensagem só sai se a transação em volta for confirmada. */
export interface IEventPublisher {
  publish<T extends keyof PublishedEvents>(type: T, data: PublishedEvents[T]): Promise<void>;
}
