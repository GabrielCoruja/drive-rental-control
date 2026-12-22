import { ModelStatic, Op } from 'sequelize';
import Reservation from '../../domain/entities/Reservation';
import IReservationPersistence, {
  NewReservation,
} from '../../domain/repositories/Reservation/IReservationPersistence';
import CarModel from './database/models/CarModel';
import ReservationModel from './database/models/ReservationModel';

class ReservationPersistence implements IReservationPersistence {
  constructor(
    private reservationModel: ModelStatic<ReservationModel>,
    private carModel: ModelStatic<CarModel>,
  ) { }

  async save(reservation: NewReservation): Promise<void> {
    await this.reservationModel.create(reservation);
  }

  async exists(registrationId: string): Promise<boolean> {
    return await this.reservationModel.count({ where: { registrationId } }) > 0;
  }

  async delete(registrationId: string): Promise<void> {
    await this.reservationModel.destroy({ where: { registrationId } });
  }

  async getAll(): Promise<Reservation[]> {
    const reservations = await this.reservationModel.findAll({
      where: { date: { [Op.gte]: new Date().toISOString().slice(0, 10) } },
      include: [{ model: this.carModel, as: 'car' }],
      order: [['date', 'ASC']],
    });
    return reservations.map(({ id, licensePlateId, car, date, eventName, attendeeName }) => ({
      id, licensePlateId, carName: car!.name, date, eventName, attendeeName,
    }));
  }
}

export default ReservationPersistence;
