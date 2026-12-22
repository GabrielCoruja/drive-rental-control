import { QueryTypes } from 'sequelize';
import db, { migrate } from '../support/database';

describe('Migration of old rentals', () => {
  it('keeps every record and gives each one its own id', async () => {
    await migrate(0, 3);
    await db.query("INSERT INTO cars (license_plate_id, name, brand, color) VALUES ('ABC-1234', 'Corsa', 'Chevrolet', 'red')");
    await db.query("INSERT INTO drivers (id, fullname, email) VALUES (1, 'Lucas', 'l@email.com')");
    await db.query(`INSERT INTO rental_cars (license_plate_id, driver_id, start_date, end_date, description) VALUES
      ('ABC-1234', 1, '2024-01-10 10:00:00', '2024-01-11 10:00:00', 'primeiro'),
      ('ABC-1234', 1, '2024-02-10 10:00:00', NULL, 'segundo')`);

    await migrate(3);

    const rows = await db.query('SELECT id, description, end_date FROM rentals ORDER BY id', { type: QueryTypes.SELECT });
    expect(rows).toEqual([
      { id: 1, description: 'primeiro', end_date: '2024-01-11 10:00:00' },
      { id: 2, description: 'segundo', end_date: null },
    ]);
  });
});
