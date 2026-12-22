import Reservation from '../../entities/Reservation';

export type NewReservation = {
  registrationId: string;
  licensePlateId: string;
  date: string;
  eventName: string;
  attendeeName: string;
};

interface IReservationPersistence {
  save(reservation: NewReservation): Promise<void>;
  exists(registrationId: string): Promise<boolean>;
  delete(registrationId: string): Promise<void>;
  getAll(): Promise<Reservation[]>;
}

export default IReservationPersistence;
