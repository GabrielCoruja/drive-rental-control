import {
  DataTypes,
  Model,
  InferAttributes,
  InferCreationAttributes,
  CreationOptional,
  NonAttribute,
} from 'sequelize';
import type { CarCategory } from '../../../../domain/events/GarageEvents';
import type RentalModel from './RentalModel';
import type ReservationModel from './ReservationModel';
import db from '.';

class CarModel extends Model<InferAttributes<CarModel>,
InferCreationAttributes<CarModel>> {
  declare licensePlateId: string;
  declare name: string;
  declare brand: string;
  declare color: string;
  declare category: CreationOptional<CarCategory>;
  declare odometerKm: CreationOptional<number>;
  declare nextMaintenanceKm: CreationOptional<number>;
  declare maintenanceOrder: CreationOptional<number | null>;
  declare rentals?: NonAttribute<RentalModel[]>;
  declare reservations?: NonAttribute<ReservationModel[]>;
}

CarModel.init({
  licensePlateId: {
    type: DataTypes.CHAR(8),
    primaryKey: true,
    allowNull: false,
    validate: { is: { args: /^[A-Z]{3}-\d[0-9A-Z]\d{2}$/, msg: 'licensePlateId must look like ABC-1234 or ABC-1D23' } },
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  brand: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  color: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  category: {
    type: DataTypes.STRING(10),
    allowNull: false,
    defaultValue: 'sedan',
    validate: { isIn: { args: [['compact', 'sedan', 'coupe', 'van', 'round']], msg: 'category is unknown' } },
  },
  odometerKm: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    validate: { min: { args: [0], msg: 'odometerKm cannot be negative' } },
  },
  nextMaintenanceKm: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 10000,
  },
  maintenanceOrder: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
}, {
  tableName: 'cars',
  timestamps: false,
  underscored: true,
  sequelize: db,
});

export default CarModel;
