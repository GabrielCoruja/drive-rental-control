import { cellsLeft } from './maintenance';
import { carName, dateTime, explain, km, plate, shortDate, since, theCar, TheCar } from './text';

it('fala dos carros como a gente fala', () => {
  expect([theCar('Kombi'), theCar('Fusca'), TheCar('Brasilia'), carName('Brasilia')]).toEqual(['a Kombi', 'o Fusca', 'A Brasília', 'Brasília']);
  expect(plate('ABC-1234')).toBe('ABC 1234');
});

it('escreve números e datas em português', () => {
  expect(km(150240)).toBe('150.240 km');
  expect(shortDate('2027-03-14')).toBe('14 mar');
  expect(dateTime(new Date(2026, 11, 22, 9, 5).toISOString())).toBe('22 dez, 09:05');
});

it.each([[10, 'agora'], [60 * 12, 'há 12 min'], [3600 * 5, 'há 5 h'], [3600 * 48, 'há 2 dias']])('conta o tempo desde a saída: %i s', (seconds, text) => {
  const now = Date.now();
  expect(since(new Date(now - seconds * 1000).toISOString(), now)).toBe(text);
});

it('traduz a resposta da API e tem uma frase para o resto', () => {
  expect(explain(new Error('Car is in maintenance'))).toBe('O carro está em revisão na Oficina.');
  expect(explain(new Error('Something went wrong'))).toMatch(/tente de novo/);
});

it('acende uma célula para cada 1.000 km até a revisão', () => {
  expect(cellsLeft({ odometerKm: 39560, nextMaintenanceKm: 40000 })).toBe(1);
  expect(cellsLeft({ odometerKm: 30000, nextMaintenanceKm: 40000 })).toBe(10);
  expect(cellsLeft({ odometerKm: 40060, nextMaintenanceKm: 40000 })).toBe(0);
});
