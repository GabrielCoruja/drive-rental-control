import { bayOf, DEPTH, gateAt, parkedPose, route, turnedAway, yardLength, type Orientation, type Place } from './geometry';

const ways: [Place, Place][] = [['bay', 'street'], ['bay', 'workshop'], ['street', 'bay'], ['workshop', 'bay']];

describe.each<Orientation>(['landscape', 'portrait'])('manobras no pátio (%s)', (orientation) => {
  const alongOf = ({ x, y }: { x: number; y: number }) => (orientation === 'landscape' ? x : y);

  it.each(ways)('de %s para %s, começa e termina onde deve em todas as vagas', (from, to) => {
    for (let index = 0; index < 10; index += 1) {
      const { frames, duration } = route(index, from, to, orientation);
      const parked = parkedPose(index, orientation);
      const [first, last] = [frames[0], frames.at(-1)!];
      const atBay = from === 'bay' ? first : last;
      const outside = from === 'bay' ? last : first;

      expect(atBay.x).toBeCloseTo(parked.x);
      expect(atBay.y).toBeCloseTo(parked.y);
      expect((((atBay.angle - parked.angle) % 360) + 360) % 360).toBeCloseTo(0);
      const place = from === 'bay' ? to : from;
      if (place === 'street') expect(alongOf(outside)).toBeGreaterThan(yardLength(orientation));
      else expect(alongOf(outside)).toBeLessThan(0);

      expect(frames[0].offset).toBe(0);
      expect(last.offset).toBeCloseTo(1);
      expect(duration).toBeGreaterThan(800);
      expect(duration).toBeLessThan(5000);
    }
  });

  it('recusado na cancela, o carro para antes dela e volta para a mesma vaga', () => {
    for (let index = 0; index < 10; index += 1) {
      const { frames, duration } = turnedAway(index, orientation);
      const parked = parkedPose(index, orientation);
      const [first, last] = [frames[0], frames.at(-1)!];
      [first, last].forEach((pose) => { expect(pose.x).toBeCloseTo(parked.x); expect(pose.y).toBeCloseTo(parked.y); });
      expect(last.angle).toBeCloseTo(first.angle);
      const farthest = Math.max(...frames.map(alongOf));
      expect(farthest).toBeLessThan(gateAt(orientation) - 60);
      expect(Math.max(...frames.map(({ x, y }) => Math.hypot(x - parked.x, y - parked.y)))).toBeGreaterThan(60); // saiu mesmo da vaga
      expect([first.offset, last.offset]).toEqual([0, 1]);
      frames.slice(1).forEach((frame, i) => expect(frame.offset).toBeGreaterThanOrEqual(frames[i].offset));
      expect(duration).toBeGreaterThan(900);
      expect(duration).toBeLessThan(8000);
    }
  });

  it('nunca gira mais de 60 graus de um quadro para o outro', () => {
    ways.forEach(([from, to]) => {
      const { frames } = route(7, from, to, orientation);
      frames.slice(1).forEach((frame, i) => expect(Math.abs(frame.angle - frames[i].angle)).toBeLessThan(60));
    });
  });
});

it('distribui cinco vagas de cada lado da rua', () => {
  const bays = Array.from({ length: 10 }, (_, i) => bayOf(i, 'landscape'));
  expect(bays.filter((bay) => bay.far)).toHaveLength(5);
  expect(bays[0].u).toBe(bays[5].u);
  expect(parkedPose(0, 'landscape').y + parkedPose(5, 'landscape').y).toBe(DEPTH);
});
