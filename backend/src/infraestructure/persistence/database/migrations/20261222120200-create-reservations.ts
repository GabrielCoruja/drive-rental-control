import { DataTypes, QueryInterface } from 'sequelize';

export default {
  async up(queryInterface: QueryInterface) {
    await queryInterface.createTable('reservations', {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      registration_id: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      license_plate_id: {
        type: DataTypes.CHAR(8),
        allowNull: false,
        references: { model: 'cars', key: 'license_plate_id' },
        onDelete: 'CASCADE',
      },
      date: { type: DataTypes.DATEONLY, allowNull: false },
      event_name: { type: DataTypes.STRING, allowNull: false },
      attendee_name: { type: DataTypes.STRING, allowNull: false },
    });
    // Garantia do banco: um carro não é reservado duas vezes para o mesmo dia.
    await queryInterface.addIndex('reservations', ['license_plate_id', 'date'], { unique: true, name: 'one_reservation_per_day' });
  },

  down(queryInterface: QueryInterface) {
    return queryInterface.dropTable('reservations');
  },
};
