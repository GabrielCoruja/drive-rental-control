import {
  DataTypes,
  Model,
  InferAttributes,
  InferCreationAttributes,
  CreationOptional,
} from 'sequelize';
import db from '.';

/** Caixa de saída: a mensagem é gravada junto com a mudança que a causou e enviada depois. */
export class OutboxModel extends Model<InferAttributes<OutboxModel>,
InferCreationAttributes<OutboxModel>> {
  declare sequence: CreationOptional<number>;
  declare id: string;
  declare type: string;
  declare payload: string;
  declare sentAt: CreationOptional<Date | null>;
}

OutboxModel.init({
  sequence: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  id: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  type: { type: DataTypes.STRING(64), allowNull: false },
  payload: { type: DataTypes.TEXT, allowNull: false },
  sentAt: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'outbox', timestamps: false, underscored: true, sequelize: db,
});

/** Caixa de entrada: guarda o id do que já foi tratado, para ignorar mensagem repetida. */
export class InboxModel extends Model<InferAttributes<InboxModel>,
InferCreationAttributes<InboxModel>> {
  declare id: string;
  declare type: string;
  declare receivedAt: CreationOptional<Date>;
}

InboxModel.init({
  id: { type: DataTypes.STRING(64), primaryKey: true },
  type: { type: DataTypes.STRING(64), allowNull: false },
  receivedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, {
  tableName: 'inbox', timestamps: false, underscored: true, sequelize: db,
});
