import * as request from 'supertest';
import app from '../../application/app';
import { resetDatabase } from '../support/database';

const gol = { licensePlateId: 'GOL-1984', name: 'Gol', brand: 'Volkswagen', color: 'green' };

describe('Car routes', () => {
  beforeEach(resetDatabase);

  it('lists the fleet with status, current rental and reservations', async () => {
    const response = await request(app).get('/cars');

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(10);
    const byName = Object.fromEntries(response.body.map((car: { name: string }) => [car.name, car]));
    expect(byName.Opala).toMatchObject({
      status: 'rented', currentRental: { driverId: 2, driverName: 'João Nascimento' }, reservations: [],
    });
    expect(byName.Kombi).toMatchObject({ status: 'maintenance', odometerKm: 150240, category: 'van' });
    expect(byName.Fusca).toMatchObject({ status: 'available', currentRental: null });
    expect(byName.Fusca).not.toHaveProperty('maintenanceOrder');
  });

  it('filters by color and brand', async () => {
    const names = async (query: string) => (
      (await request(app).get(`/cars?${query}`)).body.map((car: { name: string }) => car.name).sort()
    );

    expect(await names('color=red')).toEqual(['Corsa', 'Kombi', 'Monza']);
    expect(await names('brand=Ford')).toEqual(['Corcel', 'Fiesta', 'Maverick']);
    expect(await names('color=blue&brand=Chevrolet')).toEqual(['Chevette']);
  });

  it('returns one car, or 404', async () => {
    expect((await request(app).get('/cars/ABC-1234')).body.name).toBe('Corsa');

    const missing = await request(app).get('/cars/AAA-8888');
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ message: 'Car not found' });
  });

  it('creates a car and works out the next maintenance', async () => {
    const response = await request(app).post('/cars').send({ ...gol, odometerKm: 41200 });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ ...gol, category: 'sedan', nextMaintenanceKm: 50000, status: 'available' });
  });

  it('refuses incomplete, invalid or repeated cars with a clear answer', async () => {
    const send = (body: object) => request(app).post('/cars').send(body);

    expect((await send({ licensePlateId: 'GOL-1984' })).status).toBe(400);
    expect((await send({ ...gol, licensePlateId: '1234' })).body).toEqual({ message: 'licensePlateId must look like ABC-1234 or ABC-1D23' });
    expect((await send({ ...gol, category: 'spaceship' })).body).toEqual({ message: 'category is unknown' });
    expect((await send({ ...gol, licensePlateId: 'ABC-1234' })).status).toBe(409);
  });

  it('updates a car, or answers 404', async () => {
    const updated = await request(app).put('/cars/BCD-7890').send({ color: 'blue' });
    expect(updated.body).toMatchObject({ name: 'Fiesta', color: 'blue' });
    expect((await request(app).put('/cars/AAA-8888').send(gol)).status).toBe(404);
  });

  it('removes a car without history', async () => {
    await request(app).post('/cars').send(gol);
    expect((await request(app).delete('/cars/GOL-1984')).status).toBe(204);
    expect((await request(app).get('/cars/GOL-1984')).status).toBe(404);
    expect((await request(app).delete('/cars/AAA-8888')).status).toBe(404);
  });

  // Antes a API respondia 204 e o processo caía logo depois, por uma promise que ninguém esperava.
  it('keeps a car that has rentals and stays up', async () => {
    const response = await request(app).delete('/cars/ABC-1234');

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/linked to rentals/);
    expect((await request(app).get('/cars/ABC-1234')).status).toBe(200);
  });
});
