/**
 * O pátio em medidas próprias: `u` corre ao longo da rua, da Oficina (0) até a saída,
 * e `v` vai de um lado ao outro. No celular os dois eixos trocam de lugar.
 */
export type Orientation = 'landscape' | 'portrait';
export type Place = 'bay' | 'street' | 'workshop';
export interface Pose { x: number; y: number; angle: number }
export interface Frame extends Pose { offset: number }

export const DEPTH = 560;
export const LANE = DEPTH / 2;
export const BAY_DEPTH = 206;
const PARKED = 116; // distância do carro estacionado até a borda
const MOUTH = 196; // onde a vaga encontra a rua
const OUTSIDE = 150; // quanto o carro anda depois de sumir da cena
const NOSE = 92; // do meio do carro até a frente, com uma folga
const REFUSED_MS = 700; // quanto tempo o carro espera diante da cancela fechada

const SIZES = {
  landscape: { margin: 220, pitch: 155, length: 1050 },
  portrait: { margin: 150, pitch: 126, length: 804 },
};

export const yardLength = (orientation: Orientation) => SIZES[orientation].length;
export const bayWidth = (orientation: Orientation) => SIZES[orientation].pitch - 8;
/** Onde fica a cancela, na saída para a rua. */
export const gateAt = (orientation: Orientation) => SIZES[orientation].margin + 4.5 * SIZES[orientation].pitch + 30;

/** Posição da vaga: as cinco primeiras de um lado da rua, as outras do outro. */
export function bayOf(index: number, orientation: Orientation) {
  const { margin, pitch } = SIZES[orientation];
  return { u: margin + (index % 5) * pitch, far: index >= 5 };
}

type Point = [u: number, v: number];
interface Leg { points: Point[]; speed: number; reverse?: boolean }

const cubic = ([a, b, c, d]: Point[], steps: number): Point[] => Array.from({ length: steps + 1 }, (_, i) => {
  const t = i / steps;
  const s = 1 - t;
  const mix = (k: 0 | 1) => s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * d[k];
  return [mix(0), mix(1)];
});
const line = (a: Point, b: Point, steps = 6): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps]);

/** Trechos do caminho entre a vaga e uma das saídas. O carro sai de frente e entra de ré. */
function legs(index: number, from: Place, to: Place, orientation: Orientation): Leg[] {
  const { u, far } = bayOf(index, orientation);
  const end = yardLength(orientation) + OUTSIDE;
  const edge = (place: Place) => (place === 'street' ? end : -OUTSIDE);
  const side = (v: number) => (far ? DEPTH - v : v);

  if (from !== 'bay' && to !== 'bay') return [{ points: line([edge(from), LANE], [edge(to), LANE], 12), speed: 0.62 }];
  if (from === 'bay') {
    const way = to === 'street' ? 1 : -1;
    return [
      { points: line([u, side(PARKED)], [u, side(MOUTH - 14)]), speed: 0.2 },
      { points: cubic([[u, side(MOUTH - 14)], [u, side(LANE - 14)], [u + way * 14, LANE], [u + way * 96, LANE]], 14), speed: 0.26 },
      { points: line([u + way * 96, LANE], [edge(to), LANE], 10), speed: 0.6 },
    ];
  }
  const way = from === 'street' ? -1 : 1; // sentido em que o carro entra
  const swing = LANE + (far ? -20 : 20); // abre um pouco para o lado oposto antes da ré
  const stop: Point = [u + way * 70, swing];
  return [
    { points: line([edge(from), LANE], [u - way * 40, LANE], 10), speed: 0.52 },
    { points: cubic([[u - way * 40, LANE], [u + way * 6, LANE], [u + way * 24, swing], stop], 8), speed: 0.3 },
    { points: cubic([stop, [u + way * 14, swing], [u, side(LANE - 14)], [u, side(MOUTH - 14)]], 14), speed: 0.18, reverse: true },
    { points: line([u, side(MOUTH - 14)], [u, side(PARKED)]), speed: 0.14, reverse: true },
  ];
}

const project = ([u, v]: Point, orientation: Orientation): [number, number] => (orientation === 'landscape' ? [u, v] : [v, u]);
// O desenho do carro aponta para cima; por isso os 90 graus a mais.
const heading = (dx: number, dy: number) => (Math.atan2(dy, dx) * 180) / Math.PI + 90;

export function parkedPose(index: number, orientation: Orientation): Pose {
  const { u, far } = bayOf(index, orientation);
  const [x, y] = project([u, far ? DEPTH - PARKED : PARKED], orientation);
  const [dx, dy] = project([0, far ? -1 : 1], orientation);
  return { x, y, angle: heading(dx, dy) };
}

/** Quadros da manobra, com o tempo de cada um proporcional à distância e à velocidade do trecho. */
export function route(index: number, from: Place, to: Place, orientation: Orientation): { frames: Frame[]; duration: number } {
  let clock = 0;
  const frames: (Pose & { time: number })[] = [];
  legs(index, from, to, orientation).forEach(({ points, speed, reverse }) => {
    points.forEach((point, i) => {
      const [x, y] = project(point, orientation);
      const [ax, ay] = project(points[Math.max(0, i - 1)], orientation);
      const [bx, by] = project(points[Math.min(points.length - 1, i + 1)], orientation);
      const angle = heading(bx - ax, by - ay) + (reverse ? 180 : 0);
      const last = frames.at(-1);
      if (last) {
        if (i === 0) return; // começa onde o trecho anterior terminou
        clock += Math.hypot(x - last.x, y - last.y) / speed;
      }
      // Gira sempre pelo caminho mais curto, sem dar a volta completa.
      const turned = last ? last.angle + ((((angle - last.angle) % 360) + 540) % 360) - 180 : angle;
      frames.push({ x, y, angle: turned, time: clock });
    });
  });
  return { duration: clock, frames: frames.map(({ time, ...pose }) => ({ ...pose, offset: time / clock })) };
}

/** O aluguel foi recusado: o carro vai até a cancela, que não abre, e volta de ré para a vaga. */
export function turnedAway(index: number, orientation: Orientation): { frames: Frame[]; duration: number } {
  const { frames, duration: usual } = route(index, 'bay', 'street', orientation);
  const duration = usual * 0.72; // está com pressa
  const along = ({ x, y }: Pose) => (orientation === 'landscape' ? x : y);
  const limit = gateAt(orientation) - NOSE;
  const beyond = frames.findIndex((frame) => along(frame) > limit);
  const [before, after] = [frames[beyond - 1], frames[beyond]];
  const t = (limit - along(before)) / (along(after) - along(before));
  const mix = (key: keyof Frame) => before[key] + (after[key] - before[key]) * t;
  const out = [...frames.slice(0, beyond), { x: mix('x'), y: mix('y'), angle: mix('angle'), offset: mix('offset') }];

  const arrival = out.at(-1)!.offset * duration;
  const total = arrival + REFUSED_MS + arrival * 1.35; // de ré, mais devagar
  const timed = [
    ...out.map(({ offset, ...pose }) => ({ ...pose, time: offset * duration })),
    ...[...out].reverse().map(({ offset, ...pose }) => ({ ...pose, time: total - offset * duration * 1.35 })),
  ];
  return { duration: total, frames: timed.map(({ time, ...pose }) => ({ ...pose, offset: time / total })) };
}
