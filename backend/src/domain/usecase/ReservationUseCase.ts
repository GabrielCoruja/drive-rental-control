import Reservation from '../entities/Reservation';
import type { ConsumedEvents, IEventPublisher } from '../events/GarageEvents';
import CarRepository from '../repositories/Car/CarRepository';
import ReservationRepository from '../repositories/Reservation/ReservationRepository';

const CATEGORY_NAME = {
  compact: 'compacto', sedan: 'sedã', coupe: 'cupê', van: 'van', round: 'redondinho',
};

/** Separa um carro para quem se inscreveu em um encontro e pediu um. */
class ReservationUseCase {
  constructor(
    private reservations: ReservationRepository,
    private cars: CarRepository,
    private events: IEventPublisher,
  ) {}

  public async getAll(): Promise<Reservation[]> {
    return this.reservations.getAll();
  }

  public async registrationCreated(data: ConsumedEvents['registration.created']): Promise<void> {
    const { registrationId, date, preferredCategory } = data;
    if (!data.needsCar || await this.reservations.exists(registrationId)) return;

    const [car] = await this.cars.getFreeOn(date, preferredCategory);
    if (!car) {
      const kind = preferredCategory ? CATEGORY_NAME[preferredCategory] : 'carro';
      const reason = `Nenhum ${kind} livre nessa data`;
      await this.events.publish('car.unavailable', { registrationId, date, reason });
      return;
    }

    const { licensePlateId, name: carName } = car;
    const { eventName, attendeeName } = data;
    await this.reservations.create({
      registrationId, licensePlateId, date, eventName, attendeeName,
    });
    await this.events.publish('car.reserved', { registrationId, licensePlateId, carName, date });
  }

  public async registrationCancelled(
    data: ConsumedEvents['registration.cancelled'],
  ): Promise<void> {
    await this.reservations.delete(data.registrationId);
  }
}

export default ReservationUseCase;
