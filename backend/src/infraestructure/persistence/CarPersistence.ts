import { ModelStatic, Op, Transaction, WhereOptions } from 'sequelize';
import Car from '../../domain/entities/Car';
import type { CarCategory } from '../../domain/events/GarageEvents';
import ICarPersistence, {
  CarFilter, CarInput, FleetChange,
} from '../../domain/repositories/Car/ICarPersistence';
import CarModel from './database/models/CarModel';
import DriverModel from './database/models/DriverModel';
import RentalModel from './database/models/RentalModel';
import ReservationModel from './database/models/ReservationModel';

const MAINTENANCE_STEP_KM = 10000;
const nextStep = (km: number) => (Math.floor(km / MAINTENANCE_STEP_KM) + 1) * MAINTENANCE_STEP_KM;
const today = () => new Date().toISOString().slice(0, 10);

const toCurrentRental = (rental: RentalModel) => ({
  id: rental.id,
  driverId: rental.driverId,
  driverName: rental.driver!.fullname,
  startDate: rental.startDate,
  description: rental.description,
});

export const toCar = (model: CarModel): Car => {
  const [open] = model.rentals ?? [];
  const reservations = (model.reservations ?? []).map(({ id, date, eventName, attendeeName }) => ({
    id, date, eventName, attendeeName,
  }));
  const {
    licensePlateId, name, brand, color, category, odometerKm, nextMaintenanceKm,
  } = model;
  return {
    licensePlateId,
    name,
    brand,
    color,
    category,
    odometerKm,
    nextMaintenanceKm,
    maintenanceOrder: model.maintenanceOrder ?? null,
    currentRental: open ? toCurrentRental(open) : null,
    reservations,
  };
};

class CarPersistence implements ICarPersistence {
  constructor(
    private carModel: ModelStatic<CarModel>,
    private rentalModel: ModelStatic<RentalModel>,
    private reservationModel: ModelStatic<ReservationModel>,
    private driverModel: ModelStatic<DriverModel>,
  ) { }

  async save(car: CarInput): Promise<Car> {
    const nextMaintenanceKm = nextStep(car.odometerKm ?? 0);
    return toCar(await this.carModel.create({ ...car, nextMaintenanceKm }));
  }

  async update(id: string, car: Partial<CarInput>): Promise<Car | null> {
    const findCar = await this.carModel.findByPk(id);
    if (!findCar) return null;

    await findCar.update(car);
    return this.getById(findCar.licensePlateId);
  }

  async updateFleet(id: string, change: FleetChange): Promise<void> {
    await this.carModel.update(change, { where: { licensePlateId: id } });
  }

  async delete(id: string): Promise<void | null> {
    const findCar = await this.carModel.findByPk(id);
    if (!findCar) return null;
    await findCar.destroy();
  }

  async getById(id: string): Promise<Car | null> {
    const [car] = await this.find({ licensePlateId: id });
    return car ?? null;
  }

  async getForUpdate(id: string): Promise<Car | null> {
    // Prende só a linha do carro; o SQLite não tem essa trava e a ignora.
    await this.carModel.findByPk(id, { lock: Transaction.LOCK.UPDATE });
    return this.getById(id);
  }

  async getAll(): Promise<Car[]> {
    return this.find();
  }

  async getAllByColorOrBrand(carFilter: CarFilter): Promise<Car[]> {
    return this.find(carFilter);
  }

  async getFreeOn(date: string, category: CarCategory | null): Promise<Car[]> {
    const taken = await this.reservationModel.findAll({ where: { date } });
    const cars = await this.find({
      licensePlateId: { [Op.notIn]: taken.map((reservation) => reservation.licensePlateId) },
      ...(category && { category }),
    });
    const kmLeft = (car: Car) => car.nextMaintenanceKm - car.odometerKm;
    return cars.sort((a, b) => kmLeft(b) - kmLeft(a));
  }

  private async find(where: WhereOptions = {}): Promise<Car[]> {
    const cars = await this.carModel.findAll({
      where,
      order: [['licensePlateId', 'ASC'], ['reservations', 'date', 'ASC']],
      include: [
        {
          model: this.rentalModel,
          as: 'rentals',
          required: false,
          where: { endDate: null },
          include: [{ model: this.driverModel, as: 'driver' }],
        },
        {
          model: this.reservationModel,
          as: 'reservations',
          required: false,
          where: { date: { [Op.gte]: today() } },
        },
      ],
    });
    return cars.map(toCar);
  }
}

export default CarPersistence;
