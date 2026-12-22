import * as request from 'supertest';
import app from '../../application/app';
import { OutboxModel } from '../../infraestructure/persistence/database/models/MessageModels';
import RentalModel from '../../infraestructure/persistence/database/models/RentalModel';
import ReservationModel from '../../infraestructure/persistence/database/models/ReservationModel';
import { contractErrors } from '../support/contract';
import { resetDatabase } from '../support/database';

const rent = (licensePlateId: string, driverId: number, description = 'job') => (
  request(app).post('/rentals').send({ licensePlateId, driverId, description })
);
const giveBack = (driverId: number, distanceKm?: unknown) => (
  request(app).put(`/rentals/${driverId}`).send({ distanceKm })
);
const outbox = async () => (await OutboxModel.findAll({ order: ['sequence'] })).map((row) => JSON.parse(row.payload));

describe('Rental routes', () => {
  beforeEach(resetDatabase);

  it('hands over the key and publishes rental.started', async () => {
    const response = await rent('ABC-1234', 3);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      licensePlateId: 'ABC-1234', carName: 'Corsa', driverId: 3, driverName: 'Maria Silva', endDate: null,
    });
    expect((await request(app).get('/cars/ABC-1234')).body.status).toBe('rented');

    const [message] = await outbox();
    expect(message).toMatchObject({ type: 'rental.started', source: '/garagem/rental', data: { rentalId: response.body.id, driverName: 'Maria Silva' } });
    expect(contractErrors(message)).toEqual([]);
  });

  // Antes a data vinha de new Date() no modelo, calculada uma vez só, quando o servidor subia.
  it('uses the moment of each rental as the start date', async () => {
    const before = Date.now();
    await new Promise((resolve) => { setTimeout(resolve, 60); });
    const { body } = await rent('ABC-1234', 3);

    expect(Date.parse(body.startDate)).toBeGreaterThanOrEqual(before + 50);
  });

  it('takes the car back, adds the distance and publishes rental.finished', async () => {
    await rent('YZA-3456', 3);
    const response = await giveBack(3, 500);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ licensePlateId: 'YZA-3456', distanceKm: 500 });
    expect((await request(app).get('/cars/YZA-3456')).body).toMatchObject({ status: 'available', odometerKm: 40060 });

    const message = (await outbox())[1];
    expect(message).toMatchObject({ type: 'rental.finished', data: { distanceKm: 500, odometerKm: 40060 } });
    expect(contractErrors(message)).toEqual([]);
  });

  // Antes a devolução regravava a data de fim de todos os usos do carro, porque a chave era a placa.
  it('does not touch older rentals of the same car', async () => {
    const before = await RentalModel.findByPk(1);
    await rent('ABC-1234', 3);
    await giveBack(3, 10);

    const after = await RentalModel.findByPk(1);
    expect(after!.endDate).toEqual(before!.endDate);
  });

  it('allows one car per driver and one driver per car', async () => {
    const busy = { message: 'Car or Driver already in use' };

    const sameCar = await rent('DEF-5678', 3);
    expect([sameCar.status, sameCar.body]).toEqual([400, busy]);
    const sameDriver = await rent('ABC-1234', 2);
    expect([sameDriver.status, sameDriver.body]).toEqual([400, busy]);
    expect(await outbox()).toEqual([]);
  });

  it('refuses unknown cars and drivers without leaking database errors', async () => {
    const noCar = await rent('AAA-0000', 3);
    expect([noCar.status, noCar.body]).toEqual([404, { message: 'Car not found' }]);
    const noDriver = await rent('ABC-1234', 99);
    expect([noDriver.status, noDriver.body]).toEqual([404, { message: 'Driver not found' }]);
  });

  it('refuses cars in maintenance or reserved for today', async () => {
    expect((await rent('STU-5678', 3)).body).toEqual({ message: 'Car is in maintenance' });

    const date = new Date().toISOString().slice(0, 10);
    await ReservationModel.create({
      registrationId: 'r1', licensePlateId: 'ABC-1234', date, eventName: 'Track day', attendeeName: 'Ana',
    });
    expect((await rent('ABC-1234', 3)).body).toEqual({ message: 'Car is reserved for today' });
  });

  it('tells apart a driver without a car and a driver that does not exist', async () => {
    expect((await giveBack(4)).body).toEqual({ message: 'Driver has no car in use' });
    expect((await giveBack(99)).body).toEqual({ message: 'Driver not found' });
  });

  it.each([-1, 1.5, 5001, 'muito'])('refuses %s as a distance', async (distance) => {
    const response = await giveBack(2, distance);
    expect([response.status, response.body]).toEqual([400, { message: 'distanceKm must be a whole number from 0 to 5000' }]);
  });

  it('undoes everything when the message cannot be saved', async () => {
    jest.spyOn(OutboxModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    jest.spyOn(console, 'error').mockImplementationOnce(() => undefined);

    const response = await rent('ABC-1234', 3);

    expect([response.status, response.body]).toEqual([500, { message: 'Something went wrong' }]);
    expect((await request(app).get('/cars/ABC-1234')).body.status).toBe('available');
  });

  it('lists recent rentals and the history of a driver', async () => {
    const recent = await request(app).get('/rentals');
    expect(recent.body).toHaveLength(6);
    expect(recent.body[0]).toMatchObject({ carName: 'Monza', driverName: 'Lucas Silva', endDate: null });

    const history = await request(app).get('/rentals/1');
    expect(history.body.fullname).toBe('Lucas Silva');
    expect(history.body.rentalCars.map((car: { name: string }) => car.name)).toEqual(['Monza', 'Corsa']);
    expect((await request(app).get('/rentals/99')).status).toBe(404);
  });
});
