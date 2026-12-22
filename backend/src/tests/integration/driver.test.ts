import * as request from 'supertest';
import app from '../../application/app';
import { resetDatabase } from '../support/database';

const driver = { fullname: 'Gabriel Coruja', email: 'gabriel@email.com' };
const notFound = { message: 'Driver not found' };

describe('Driver routes', () => {
  beforeEach(resetDatabase);

  it('lists drivers and filters by name', async () => {
    expect((await request(app).get('/drivers')).body).toHaveLength(5);
    expect((await request(app).get('/drivers?fullname=nascimento')).body).toHaveLength(2);
  });

  it('returns one driver, or 404', async () => {
    expect((await request(app).get('/drivers/1')).body).toEqual({
      id: 1, fullname: 'Lucas Silva', email: 'lucas.silva@email.com',
    });
    const missing = await request(app).get('/drivers/999');
    expect([missing.status, missing.body]).toEqual([404, notFound]);
  });

  it('creates, updates and removes a driver', async () => {
    const created = await request(app).post('/drivers').send(driver);
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: 6, ...driver });

    const updated = await request(app).put('/drivers/6').send({ email: 'novo@email.com' });
    expect(updated.body).toEqual({ id: 6, fullname: driver.fullname, email: 'novo@email.com' });
    expect((await request(app).delete('/drivers/6')).status).toBe(204);
  });

  it('refuses an invalid e-mail', async () => {
    const response = await request(app).post('/drivers').send({ ...driver, email: 'sem arroba' });
    expect([response.status, response.body]).toEqual([400, { message: 'email must be valid' }]);
  });

  it('answers 404 when updating or removing someone who does not exist', async () => {
    expect((await request(app).put('/drivers/999').send(driver)).body).toEqual(notFound);
    expect((await request(app).delete('/drivers/999')).body).toEqual(notFound);
  });
});
