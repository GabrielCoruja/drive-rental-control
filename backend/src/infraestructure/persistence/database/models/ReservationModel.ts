import {
  DataTypes,
  Model,
  InferAttributes,
  InferCreationAttributes,
  CreationOptional,
  NonAttribute,
} from 'sequelize';
import db from '.';
import CarModel from './CarModel';

class ReservationModel extends Model<InferAttributes<ReservationModel>,
InferCreationAttributes<ReservationModel>> {
  declare id: CreationOptional<number>;
  declare registrationId: string;
  declare licensePlateId: string;
  declare date: string;
  declare eventName: string;
  declare attendeeName: string;
  declare car?: NonAttribute<CarModel>;
}

ReservationModel.init({
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  registrationId: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  licensePlateId: { type: DataTypes.CHAR(8), allowNull: false },
  date: { type: DataTypes.DATEONLY, allowNull: false },
  eventName: { type: DataTypes.STRING, allowNull: false },
  attendeeName: { type: DataTypes.STRING, allowNull: false },
}, {
  tableName: 'reservations',
  timestamps: false,
  underscored: true,
  sequelize: db,
});

CarModel.hasMany(ReservationModel, { foreignKey: 'licensePlateId', as: 'reservations' });
ReservationModel.belongsTo(CarModel, { foreignKey: 'licensePlateId', as: 'car' });

export default ReservationModel;
