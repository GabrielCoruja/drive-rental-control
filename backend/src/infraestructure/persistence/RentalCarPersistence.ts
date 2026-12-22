import { ModelStatic } from 'sequelize';
import RentalCar from '../../domain/entities/RentalCar';
import IRentalCarPersistence, {
  DriverHistory, NewRental,
} from '../../domain/repositories/RentalCar/IRentalCarPersistence';
import CarModel from './database/models/CarModel';
import DriverModel from './database/models/DriverModel';
import RentalModel from './database/models/RentalModel';

const toRental = (model: RentalModel): RentalCar => ({
  id: model.id,
  licensePlateId: model.licensePlateId,
  carName: model.car!.name,
  driverId: model.driverId,
  driverName: model.driver!.fullname,
  startDate: model.startDate,
  endDate: model.endDate,
  distanceKm: model.distanceKm,
  description: model.description,
});

const toHistoryLine = ({ car, startDate, endDate, distanceKm, description }: RentalModel) => ({
  licensePlateId: car!.licensePlateId,
  name: car!.name,
  brand: car!.brand,
  color: car!.color,
  startDate,
  endDate,
  distanceKm,
  description,
});

class RentalCarPersistence implements IRentalCarPersistence {
  private withNames;

  constructor(
    private rentalModel: ModelStatic<RentalModel>,
    private driverModel: ModelStatic<DriverModel>,
    private carModel: ModelStatic<CarModel>,
  ) {
    this.withNames = [
      { model: this.carModel, as: 'car' },
      { model: this.driverModel, as: 'driver' },
    ];
  }

  async save(rental: NewRental): Promise<RentalCar> {
    const { id } = await this.rentalModel.create(rental);
    return this.getById(id);
  }

  async finish(id: number, distanceKm: number): Promise<RentalCar> {
    // O filtro é pelo id do aluguel: os usos anteriores do mesmo carro não mudam.
    await this.rentalModel.update({ endDate: new Date(), distanceKm }, { where: { id } });
    return this.getById(id);
  }

  async getOpenByDriver(driverId: number): Promise<RentalCar | null> {
    const open = await this.rentalModel.findOne({
      where: { driverId, endDate: null },
      include: this.withNames,
    });
    return open && toRental(open);
  }

  async getRecent(limit: number): Promise<RentalCar[]> {
    const rentals = await this.rentalModel.findAll({
      include: this.withNames, order: [['id', 'DESC']], limit,
    });
    return rentals.map(toRental);
  }

  async getDriverHistory(driverId: number): Promise<DriverHistory | null> {
    const driver = await this.driverModel.findByPk(driverId);
    if (!driver) return null;

    const rentals = await this.rentalModel.findAll({
      where: { driverId }, include: this.withNames, order: [['id', 'DESC']],
    });
    const { id, fullname, email } = driver;
    return { id, fullname, email, rentalCars: rentals.map(toHistoryLine) };
  }

  private async getById(id: number): Promise<RentalCar> {
    const rental = await this.rentalModel.findByPk(id, {
      include: this.withNames, rejectOnEmpty: true,
    });
    return toRental(rental);
  }
}

export default RentalCarPersistence;
