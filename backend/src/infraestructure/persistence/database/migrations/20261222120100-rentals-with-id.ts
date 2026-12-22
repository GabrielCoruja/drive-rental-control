import { DataTypes, QueryInterface } from 'sequelize';

/**
 * A tabela antiga não tinha chave própria: o modelo usava a placa, e devolver um carro
 * regravava a data de fim de todos os usos anteriores dele. Agora cada uso tem o seu id.
 */
const car = { model: 'cars', key: 'license_plate_id' };
const driver = { model: 'drivers', key: 'id' };
const shared = {
  license_plate_id: { type: DataTypes.CHAR(8), allowNull: false, references: car },
  driver_id: { type: DataTypes.INTEGER, allowNull: false, references: driver },
  start_date: { type: DataTypes.DATE, allowNull: false },
  end_date: { type: DataTypes.DATE, allowNull: true },
  description: { type: DataTypes.STRING, allowNull: false },
};
const COLUMNS = Object.keys(shared).join(', ');

export default {
  async up(queryInterface: QueryInterface) {
    await queryInterface.createTable('rentals', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      ...shared,
      distance_km: { type: DataTypes.INTEGER, allowNull: true },
    });
    await queryInterface.sequelize.query(
      `INSERT INTO rentals (${COLUMNS}) SELECT ${COLUMNS} FROM rental_cars ORDER BY start_date`,
    );
    await queryInterface.dropTable('rental_cars');
  },

  async down(queryInterface: QueryInterface) {
    await queryInterface.createTable('rental_cars', shared);
    await queryInterface.sequelize.query(
      `INSERT INTO rental_cars (${COLUMNS}) SELECT ${COLUMNS} FROM rentals`,
    );
    await queryInterface.dropTable('rentals');
  },
};
