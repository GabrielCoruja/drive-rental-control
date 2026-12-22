import { randomUUID } from 'node:crypto';
import * as fake from '@onify/fake-amqplib';
import type { ChannelModel, ConfirmChannel } from 'amqplib';
import * as request from 'supertest';
import app from '../../application/app';
import { inbox } from '../../infraestructure/factories/MessengerFactory';
import { outbox } from '../../infraestructure/factories/shared';
import { Envelope } from '../../infraestructure/messaging/Envelope';
import Messenger from '../../infraestructure/messaging/Messenger';
import { DEAD_QUEUE, EVENTS_EXCHANGE, INBOX_QUEUE } from '../../infraestructure/messaging/topology';
import { InboxModel, OutboxModel } from '../../infraestructure/persistence/database/models/MessageModels';
import ReservationModel from '../../infraestructure/persistence/database/models/ReservationModel';
import { contractErrors } from '../support/contract';
import { resetDatabase } from '../support/database';

const envelope = (type: string, data: object, id: string = randomUUID()): Envelope => ({
  specversion: '1.0',
  id,
  source: '/garagem/workshop',
  type,
  time: new Date().toISOString(),
  datacontenttype: 'application/json',
  correlationid: 'conversa-1',
  data,
});
const registration = (registrationId: string, extra: object = {}) => envelope('registration.created', {
  registrationId, eventId: 1, eventName: 'Track day', date: '2099-03-14', attendeeName: 'Marina', needsCar: true, preferredCategory: 'coupe', ...extra,
});
const published = async () => (await OutboxModel.findAll({ order: ['sequence'] })).map((row) => JSON.parse(row.payload) as Envelope<Record<string, unknown>>);
const statusOf = async (plate: string) => (await request(app).get(`/cars/${plate}`)).body.status;

describe('Messages from the other systems', () => {
  beforeEach(resetDatabase);

  it('takes the car out of the fleet during maintenance and brings it back', async () => {
    await inbox.receive(envelope('maintenance.opened', { serviceOrderId: 7, licensePlateId: 'ABC-1234', carName: 'Corsa', odometerKm: 50010 }));
    expect(await statusOf('ABC-1234')).toBe('maintenance');

    await inbox.receive(envelope('maintenance.finished', { serviceOrderId: 7, licensePlateId: 'ABC-1234', odometerKm: 50010, nextAtKm: 60010, finishedAt: new Date().toISOString() }));
    const { body } = await request(app).get('/cars/ABC-1234');
    expect(body).toMatchObject({ status: 'available', nextMaintenanceKm: 60010 });
  });

  it('waits for the car to come back when it was rented again before the notice', async () => {
    await inbox.receive(envelope('maintenance.opened', { serviceOrderId: 8, licensePlateId: 'DEF-5678', carName: 'Opala', odometerKm: 80001 }));
    expect(await statusOf('DEF-5678')).toBe('rented');

    await request(app).put('/rentals/2').send({ distanceKm: 0 });
    expect(await statusOf('DEF-5678')).toBe('maintenance');
  });

  it('reserves a car of the chosen kind and says when there is none left', async () => {
    for (const id of ['a', 'b', 'c']) await inbox.receive(registration(id));

    const messages = await published();
    expect(messages.map((message) => message.type)).toEqual(['car.reserved', 'car.reserved', 'car.unavailable']);
    expect(messages.map((message) => message.data.carName)).toEqual(['Opala', 'Maverick', undefined]);
    expect(messages[2].data.reason).toBe('Nenhum cupê livre nessa data');
    expect(messages.every((message) => message.correlationid === 'conversa-1')).toBe(true);
    messages.forEach((message) => expect(contractErrors(message)).toEqual([]));
    expect((await request(app).get('/reservations')).body).toHaveLength(2);
  });

  it('frees the car when the registration is cancelled', async () => {
    await inbox.receive(registration('a'));
    await inbox.receive(envelope('registration.cancelled', { registrationId: 'a' }));
    expect(await ReservationModel.count()).toBe(0);
  });

  it('ignores a message that was already handled', async () => {
    const message = registration('a');
    await inbox.receive(message);
    await inbox.receive(message);

    expect(await InboxModel.count()).toBe(1);
    expect(await published()).toHaveLength(1);
  });

  it('does nothing for registrations without a car', async () => {
    await inbox.receive(registration('a', { needsCar: false, preferredCategory: null }));
    expect(await published()).toEqual([]);
  });
});

describe('RabbitMQ connection', () => {
  let connection: ChannelModel;
  let channel: ConfirmChannel;
  let messenger: Messenger;
  const until = async (test: () => Promise<boolean> | boolean) => {
    for (let i = 0; i < 100 && !await test(); i += 1) await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(await test()).toBe(true);
  };

  beforeEach(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await resetDatabase();
    fake.resetMock();
    connection = await fake.connect('amqp://fake') as unknown as ChannelModel;
    channel = await connection.createConfirmChannel();
    messenger = new Messenger(async () => connection, outbox, inbox);
    await messenger.start();
  });

  afterEach(async () => {
    await messenger.stop();
    jest.restoreAllMocks();
  });

  it('sends what is waiting in the outbox and marks it as sent', async () => {
    const received: Envelope[] = [];
    await channel.assertQueue('spy');
    await channel.bindQueue('spy', EVENTS_EXCHANGE, 'rental.*');
    await channel.consume('spy', (message) => { received.push(JSON.parse(message!.content.toString())); }, { noAck: true });

    await request(app).post('/rentals').send({ licensePlateId: 'ABC-1234', driverId: 3, description: 'job' });
    messenger.kick();

    await until(() => received.length === 1);
    expect(received[0].type).toBe('rental.started');
    await until(async () => await OutboxModel.count({ where: { sentAt: null } }) === 0);
  });

  it('handles messages that arrive in its queue', async () => {
    const message = envelope('maintenance.opened', { serviceOrderId: 9, licensePlateId: 'GHI-9012', carName: 'Chevette', odometerKm: 100200 });
    channel.publish(EVENTS_EXCHANGE, message.type, Buffer.from(JSON.stringify(message)));

    await until(async () => await statusOf('GHI-9012') === 'maintenance');
    expect((await channel.checkQueue(INBOX_QUEUE)).messageCount).toBe(0);
  });

  it('sends a message to the error queue after the last attempt', async () => {
    const refusedTwice = { 'x-death': [{ queue: INBOX_QUEUE, count: 2 }] };
    channel.sendToQueue(INBOX_QUEUE, Buffer.from('{ json quebrado'), { headers: refusedTwice });

    await until(async () => (await channel.checkQueue(DEAD_QUEUE)).messageCount === 1);
    const dead = await channel.get(DEAD_QUEUE);
    expect(dead && dead.properties.headers?.['x-error']).toMatch(/JSON/);
    expect(await ReservationModel.count()).toBe(0);
  });
});
