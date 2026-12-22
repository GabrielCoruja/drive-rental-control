import { QueryInterface } from 'sequelize';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);

// [placa, motorista, saiu há x horas, voltou há x horas, km rodados]
const rentals: [string, number, number, number | null, number | null][] = [
  ['ABC-1234', 1, 170, 122, 310],
  ['GHI-9012', 3, 120, 97, 145],
  ['STU-5678', 4, 75, 27, 420],
  ['BCD-7890', 5, 52, 30, 88],
  ['DEF-5678', 2, 47, null, null],
  ['JKL-3456', 1, 5, null, null],
];

export default {
  up(queryInterface: QueryInterface) {
    return queryInterface.bulkInsert('rentals', rentals.map(
      ([licensePlateId, driverId, start, end, distanceKm]) => ({
        license_plate_id: licensePlateId,
        driver_id: driverId,
        start_date: hoursAgo(start),
        end_date: end === null ? null : hoursAgo(end),
        distance_km: distanceKm,
        description: 'job',
      }),
    ), {});
  },

  down(queryInterface: QueryInterface) {
    return queryInterface.bulkDelete('rentals', {});
  }
};
