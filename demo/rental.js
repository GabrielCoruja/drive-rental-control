/*
  Locadora simulada. Mesmas rotas, regras e mensagens de garagem-locadora/backend.
*/
import { Refusal, newId } from './broker.js';

const HOUR = 3_600_000;

const CARS = [
  ['ABC-1234', 'Corsa', 'Chevrolet', 'red', 'compact', 48_210, 50_000],
  ['DEF-5678', 'Opala', 'Chevrolet', 'gray', 'coupe', 71_640, 80_000],
  ['GHI-9012', 'Chevette', 'Chevrolet', 'blue', 'sedan', 96_480, 100_000],
  ['JKL-3456', 'Monza', 'Chevrolet', 'red', 'sedan', 63_905, 70_000],
  ['MNO-7890', 'Fusca', 'Volkswagen', 'gray', 'round', 118_730, 120_000],
  ['PQR-1234', 'Brasilia', 'Volkswagen', 'blue', 'compact', 84_020, 90_000],
  ['STU-5678', 'Kombi', 'Volkswagen', 'red', 'van', 150_240, 150_000],
  ['VWX-9012', 'Corcel', 'Ford', 'gray', 'sedan', 57_415, 60_000],
  ['YZA-3456', 'Maverick', 'Ford', 'blue', 'coupe', 39_560, 40_000],
  ['BCD-7890', 'Fiesta', 'Ford', 'green', 'compact', 22_180, 30_000],
];

const DRIVERS = [
  [1, 'Lucas Silva', 'lucas.silva@email.com'],
  [2, 'João Nascimento', 'joao.nascimento@email.com'],
  [3, 'Maria Silva', 'maria.silva@email.com'],
  [4, 'Pedro Silva', 'pedro.silva@email.com'],
  [5, 'Pedro Nascimento', 'pedro.nascimento@email.com'],
];

const CATEGORY_NAME = { compact: 'compacto', sedan: 'sedã', coupe: 'cupê', van: 'van', round: 'redondinho' };
const IN_USE = 'Car or Driver already in use';

const day = (time) => new Date(time).toISOString().slice(0, 10);
const openRental = (own, test) => own.rentals.find((rental) => !rental.endDate && test(rental));
const findCar = (own, plate) => {
  const car = own.cars.find((item) => item.licensePlateId === plate);
  if (!car) throw new Refusal(404, 'Car not found');
  return car;
};
const findDriver = (own, id) => {
  const driver = own.drivers.find((item) => item.id === Number(id));
  if (!driver) throw new Refusal(404, 'Driver not found');
  return driver;
};

function viewCar(own, car) {
  const rental = openRental(own, (item) => item.licensePlateId === car.licensePlateId);
  const { maintenanceOrder, ...fields } = car;
  let status = 'available';
  if (rental) status = 'rented';
  else if (maintenanceOrder) status = 'maintenance';
  return {
    ...fields,
    status,
    currentRental: rental
      ? { id: rental.id, driverId: rental.driverId, driverName: findDriver(own, rental.driverId).fullname, startDate: rental.startDate, description: rental.description }
      : null,
    reservations: own.reservations
      .filter((item) => item.licensePlateId === car.licensePlateId)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ id, date, eventName, attendeeName }) => ({ id, date, eventName, attendeeName })),
  };
}

const viewRental = (own, rental) => ({
  ...rental,
  carName: findCar(own, rental.licensePlateId).name,
  driverName: findDriver(own, rental.driverId).fullname,
});

function startRental({ own, now, publish }, { body }) {
  const { licensePlateId, driverId, description = 'job' } = body ?? {};
  const car = findCar(own, licensePlateId);
  const driver = findDriver(own, driverId);
  if (openRental(own, (item) => item.licensePlateId === licensePlateId || item.driverId === driver.id)) throw new Refusal(400, IN_USE);
  if (car.maintenanceOrder) throw new Refusal(400, 'Car is in maintenance');
  if (own.reservations.some((item) => item.licensePlateId === licensePlateId && item.date === day(now))) throw new Refusal(400, 'Car is reserved for today');
  own.nextRental += 1;
  const rental = { id: own.nextRental, licensePlateId, driverId: driver.id, startDate: new Date(now).toISOString(), endDate: null, distanceKm: null, description };
  own.rentals.push(rental);
  publish('rental.started', { rentalId: rental.id, licensePlateId, carName: car.name, driverId: driver.id, driverName: driver.fullname, startedAt: rental.startDate });
  return [201, viewRental(own, rental)];
}

function finishRental({ own, now, publish }, { params, body }) {
  const driver = findDriver(own, params.driverId);
  const rental = openRental(own, (item) => item.driverId === driver.id);
  if (!rental) throw new Refusal(404, 'Driver has no car in use');
  const distanceKm = Number(body?.distanceKm ?? 0);
  if (!Number.isInteger(distanceKm) || distanceKm < 0 || distanceKm > 5000) throw new Refusal(400, 'distanceKm must be a whole number from 0 to 5000');
  const car = findCar(own, rental.licensePlateId);
  rental.endDate = new Date(now).toISOString();
  rental.distanceKm = distanceKm;
  car.odometerKm += distanceKm;
  publish('rental.finished', { rentalId: rental.id, licensePlateId: car.licensePlateId, carName: car.name, distanceKm, odometerKm: car.odometerKm, finishedAt: rental.endDate });
  return [200, viewRental(own, rental)];
}

function reserveCar({ own, publish }, data) {
  if (!data.needsCar || own.reservations.some((item) => item.registrationId === data.registrationId)) return;
  const taken = new Set(own.reservations.filter((item) => item.date === data.date).map((item) => item.licensePlateId));
  const free = own.cars.filter((car) => !taken.has(car.licensePlateId) && (!data.preferredCategory || car.category === data.preferredCategory));
  if (!free.length) {
    const kind = data.preferredCategory ? CATEGORY_NAME[data.preferredCategory] : 'carro';
    publish('car.unavailable', { registrationId: data.registrationId, date: data.date, reason: `Nenhum ${kind} livre nessa data` });
    return;
  }
  // Prefere quem rodou menos: sobra mais quilometragem até a próxima revisão.
  const [car] = free.sort((a, b) => (b.nextMaintenanceKm - b.odometerKm) - (a.nextMaintenanceKm - a.odometerKm));
  own.reservations.push({ id: newId(), registrationId: data.registrationId, licensePlateId: car.licensePlateId, date: data.date, eventName: data.eventName, attendeeName: data.attendeeName });
  publish('car.reserved', { registrationId: data.registrationId, licensePlateId: car.licensePlateId, carName: car.name, date: data.date });
}

export default {
  consumes: {
    'maintenance.opened': ({ own }, data) => { findCar(own, data.licensePlateId).maintenanceOrder = data.serviceOrderId; },
    'maintenance.finished': ({ own }, data) => {
      const car = findCar(own, data.licensePlateId);
      car.maintenanceOrder = null;
      car.nextMaintenanceKm = data.nextAtKm;
    },
    'registration.created': reserveCar,
    'registration.cancelled': ({ own }, data) => { own.reservations = own.reservations.filter((item) => item.registrationId !== data.registrationId); },
  },

  routes: [
    ['GET', '/cars', ({ own }, { query }) => [200, own.cars
      .filter((car) => (!query.color || car.color === query.color) && (!query.brand || car.brand === query.brand))
      .map((car) => viewCar(own, car))]],
    ['GET', '/cars/:id', ({ own }, { params }) => [200, viewCar(own, findCar(own, params.id))]],
    ['GET', '/drivers', ({ own }, { query }) => [200, own.drivers.filter((driver) => !query.fullname || driver.fullname.toLowerCase().includes(query.fullname.toLowerCase()))]],
    ['POST', '/drivers', ({ own }, { body }) => {
      const driver = { id: Math.max(...own.drivers.map((item) => item.id)) + 1, fullname: body.fullname, email: body.email };
      own.drivers.push(driver);
      return [201, driver];
    }],
    ['GET', '/rentals', ({ own }) => [200, own.rentals.slice(-50).reverse().map((rental) => viewRental(own, rental))]],
    ['POST', '/rentals', startRental],
    ['PUT', '/rentals/:driverId', finishRental],
    ['GET', '/reservations', ({ own }) => [200, own.reservations
      .map(({ registrationId, ...item }) => ({ ...item, carName: findCar(own, item.licensePlateId).name }))
      .sort((a, b) => a.date.localeCompare(b.date))]],
  ],

  seed(now) {
    const at = (hours) => new Date(now - hours * HOUR).toISOString();
    return {
      nextRental: 6,
      cars: CARS.map(([licensePlateId, name, brand, color, category, odometerKm, nextMaintenanceKm]) => ({
        licensePlateId, name, brand, color, category, odometerKm, nextMaintenanceKm, maintenanceOrder: name === 'Kombi' ? 2 : null,
      })),
      drivers: DRIVERS.map(([id, fullname, email]) => ({ id, fullname, email })),
      rentals: [
        { id: 1, licensePlateId: 'ABC-1234', driverId: 1, startDate: at(170), endDate: at(122), distanceKm: 310, description: 'job' },
        { id: 2, licensePlateId: 'GHI-9012', driverId: 3, startDate: at(120), endDate: at(97), distanceKm: 145, description: 'job' },
        { id: 3, licensePlateId: 'STU-5678', driverId: 4, startDate: at(75), endDate: at(27), distanceKm: 420, description: 'job' },
        { id: 4, licensePlateId: 'BCD-7890', driverId: 5, startDate: at(52), endDate: at(30), distanceKm: 88, description: 'job' },
        { id: 5, licensePlateId: 'DEF-5678', driverId: 2, startDate: at(47), endDate: null, distanceKm: null, description: 'job' },
        { id: 6, licensePlateId: 'JKL-3456', driverId: 1, startDate: at(5), endDate: null, distanceKm: null, description: 'job' },
      ],
      reservations: [],
    };
  },
};
