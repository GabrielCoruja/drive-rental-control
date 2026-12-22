import {
  DataTypes,
  Model,
  InferAttributes,
  InferCreationAttributes,
  CreationOptional,
  NonAttribute,
} from 'sequelize';
import db from '.';
import DriverModel from './DriverModel';
import CarModel from './CarModel';

class RentalModel extends Model<InferAttributes<RentalModel>,
InferCreationAttributes<RentalModel>> {
  declare id: CreationOptional<number>;
  declare licensePlateId: string;
  declare driverId: number;
  declare startDate: CreationOptional<Date>;
  declare endDate: CreationOptional<Date | null>;
  declare distanceKm: CreationOptional<number | null>;
  declare description: string;
  declare car?: NonAttribute<CarModel>;
  declare driver?: NonAttribute<DriverModel>;
}

RentalModel.init({
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  licensePlateId: {
    type: DataTypes.CHAR(8),
    allowNull: false,
  },
  driverId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  startDate: {
    type: DataTypes.DATE,
    allowNull: false,
    // DataTypes.NOW é calculado a cada registro. new Date() aqui congelaria a hora em que o servidor subiu.
    defaultValue: DataTypes.NOW,
  },
  endDate: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  distanceKm: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  description: {
    type: DataTypes.STRING,
    allowNull: false,
  },
}, {
  tableName: 'rentals',
  timestamps: false,
  underscored: true,
  sequelize: db,
});

CarModel.hasMany(RentalModel, { foreignKey: 'licensePlateId', as: 'rentals' });
RentalModel.belongsTo(CarModel, { foreignKey: 'licensePlateId', as: 'car' });
DriverModel.hasMany(RentalModel, { foreignKey: 'driverId', as: 'rentals' });
RentalModel.belongsTo(DriverModel, { foreignKey: 'driverId', as: 'driver' });

export default RentalModel;
