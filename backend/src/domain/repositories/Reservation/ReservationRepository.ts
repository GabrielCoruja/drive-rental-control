import Reservation from '../../entities/Reservation';
import IReservationPersistence, { NewReservation } from './IReservationPersistence';

class ReservationRepository {
  constructor(private iReservationPersistence: IReservationPersistence) { }

  async create(reservation: NewReservation): Promise<void> {
    return this.iReservationPersistence.save(reservation);
  }

  async exists(registrationId: string): Promise<boolean> {
    return this.iReservationPersistence.exists(registrationId);
  }

  async delete(registrationId: string): Promise<void> {
    return this.iReservationPersistence.delete(registrationId);
  }

  async getAll(): Promise<Reservation[]> {
    return this.iReservationPersistence.getAll();
  }
}

export default ReservationRepository;
