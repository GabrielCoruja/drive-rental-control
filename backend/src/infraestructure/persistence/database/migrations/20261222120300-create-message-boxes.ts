import { DataTypes, QueryInterface } from 'sequelize';

export default {
  async up(queryInterface: QueryInterface) {
    await queryInterface.createTable('outbox', {
      sequence: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      id: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      type: { type: DataTypes.STRING(64), allowNull: false },
      payload: { type: DataTypes.TEXT, allowNull: false },
      sent_at: { type: DataTypes.DATE, allowNull: true },
    });
    await queryInterface.addIndex('outbox', ['sent_at', 'sequence'], { name: 'outbox_waiting' });
    await queryInterface.createTable('inbox', {
      id: { type: DataTypes.STRING(64), primaryKey: true, allowNull: false },
      type: { type: DataTypes.STRING(64), allowNull: false },
      received_at: { type: DataTypes.DATE, allowNull: false },
    });
  },

  async down(queryInterface: QueryInterface) {
    await queryInterface.dropTable('inbox');
    await queryInterface.dropTable('outbox');
  },
};
