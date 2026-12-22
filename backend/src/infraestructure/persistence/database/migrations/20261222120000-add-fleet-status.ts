import { DataTypes, QueryInterface } from 'sequelize';

const columns = {
  category: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'sedan' },
  odometer_km: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  next_maintenance_km: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10000 },
  maintenance_order: { type: DataTypes.INTEGER, allowNull: true },
};

export default {
  async up(queryInterface: QueryInterface) {
    for (const [name, definition] of Object.entries(columns)) {
      await queryInterface.addColumn('cars', name, definition);
    }
  },

  async down(queryInterface: QueryInterface) {
    for (const name of Object.keys(columns)) await queryInterface.removeColumn('cars', name);
  },
};
