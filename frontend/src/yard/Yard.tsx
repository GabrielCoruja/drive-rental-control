import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import type { Car, CarStatus } from '../types';
import { carName, plate, shortDate } from '../lib/text';
import { CarPaint, CarTop } from './CarTop';
import { Floor } from './Floor';
import { bayOf, bayWidth, BAY_DEPTH, DEPTH, parkedPose, route, turnedAway, yardLength, type Orientation, type Place, type Pose } from './geometry';

const PLACE: Record<CarStatus, Place> = { available: 'bay', rented: 'street', maintenance: 'workshop' };
const STATUS_TEXT: Record<CarStatus, string> = { available: 'livre', rented: 'na rua', maintenance: 'na oficina' };

const media = (query: string) => (typeof window.matchMedia === 'function' ? window.matchMedia(query) : null);
const useMedia = (query: string) => useSyncExternalStore(
  (listener) => { const list = media(query); list?.addEventListener('change', listener); return () => list?.removeEventListener('change', listener); },
  () => media(query)?.matches ?? false,
);

/** Carro que a cancela não deixou sair. O número muda a cada recusa, para a manobra repetir. */
export interface Refusal { licensePlateId: string; turn: number }

interface YardProps {
  cars: Car[];
  selected: string | null;
  refusal: Refusal | null;
  onSelect: (licensePlateId: string) => void;
}

/** O pátio visto de cima. Os carros se movem quando a situação muda, inclusive por mensagem de outro sistema. */
export function Yard({ cars, selected, refusal, onSelect }: YardProps) {
  const orientation: Orientation = useMedia('(max-width: 720px)') ? 'portrait' : 'landscape';
  const [through, setThrough] = useState(0); // carros passando pela cancela agora
  const width = orientation === 'landscape' ? yardLength(orientation) : DEPTH;
  const height = orientation === 'landscape' ? DEPTH : yardLength(orientation);
  const unit = (value: number) => `${(value / width) * 100}cqw`;
  const onGate = (delta: number) => setThrough((count) => count + delta);

  return (
    <div className={`yard yard--${orientation}`} style={{ aspectRatio: `${width} / ${height}` }}>
      <CarPaint />
      <Floor orientation={orientation} charging={cars.map((car) => car.status === 'available')} gateOpen={through > 0} />
      <span className="yard__sign yard__sign--workshop led" aria-hidden="true">oficina</span>
      <span className="yard__sign yard__sign--street led" aria-hidden="true">rua</span>
      <ul className="bays" aria-label="Vagas do pátio">
        {cars.map((car, index) => {
          const { u, far } = bayOf(index, orientation);
          const [along, across] = [u - bayWidth(orientation) / 2, far ? DEPTH - BAY_DEPTH : 0];
          const [left, top] = orientation === 'landscape' ? [along, across] : [across, along];
          const [w, h] = orientation === 'landscape' ? [bayWidth(orientation), BAY_DEPTH] : [BAY_DEPTH, bayWidth(orientation)];
          const [reservation] = car.reservations;
          return (
            <li key={car.licensePlateId} className={`bay bay--${car.status} ${far ? 'bay--far' : 'bay--near'}`} style={{ left: unit(left), top: unit(top), width: unit(w), height: unit(h) }}>
              <button type="button" aria-pressed={selected === car.licensePlateId} onClick={() => onSelect(car.licensePlateId)}>
                <span className="bay__label"><strong>{carName(car.name)}</strong> <span className="bay__plate">{plate(car.licensePlateId)}</span></span>
                <span className={car.status === 'available' ? 'so-leitor' : 'bay__status'}>{STATUS_TEXT[car.status]}</span>
                {reservation && <span className="bay__reserved"><span className="so-leitor">reservado para </span>{shortDate(reservation.date)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {cars.map((car, index) => (
        <MovingCar key={car.licensePlateId} car={car} index={index} orientation={orientation} width={width} onGate={onGate} refused={refusal?.licensePlateId === car.licensePlateId ? refusal.turn : 0} />
      ))}
    </div>
  );
}

interface MovingCarProps {
  car: Car;
  index: number;
  orientation: Orientation;
  width: number;
  onGate: (delta: number) => void;
  refused: number;
}

function MovingCar({ car, index, orientation, width, onGate, refused }: MovingCarProps) {
  const element = useRef<HTMLDivElement>(null);
  const place = PLACE[car.status];
  const at = useRef(place); // onde a última manobra termina
  const line = useRef(Promise.resolve()); // uma manobra espera a anterior
  const [rest, setRest] = useState(place);
  const [moving, setMoving] = useState(false);

  const css = ({ x, y, angle }: Pose) => `translate(${(x / width) * 100}cqw, ${(y / width) * 100}cqw) translate(-50%, -50%) rotate(${angle}deg)`;

  const drive = useEffectEvent(async (to: Place) => {
    const from = at.current;
    const node = element.current;
    at.current = to;
    if (from === to) return;
    if (!node?.animate || media('(prefers-reduced-motion: reduce)')?.matches) { setRest(to); return; }

    const { frames, duration } = route(index, from, to, orientation);
    const usesGate = from === 'street' || to === 'street';
    const animation = node.animate(frames.map(({ offset, ...pose }) => ({ offset, transform: css(pose) })), { duration, fill: 'forwards' });
    setMoving(true);
    if (usesGate) onGate(1);
    await animation.finished.catch(() => undefined);
    setMoving(false);
    setRest(to);
    if (usesGate) onGate(-1);
    // Solta a animação só depois que a tela mostrou o novo estado, para o carro não piscar.
    requestAnimationFrame(() => requestAnimationFrame(() => animation.cancel()));
  });

  /** A cancela não abriu: vai até ela e volta. */
  const turnBack = useEffectEvent(async () => {
    const node = element.current;
    if (!node?.animate || at.current !== 'bay' || media('(prefers-reduced-motion: reduce)')?.matches) return;
    const { frames, duration } = turnedAway(index, orientation);
    setMoving(true);
    await node.animate(frames.map(({ offset, ...pose }) => ({ offset, transform: css(pose) })), { duration }).finished.catch(() => undefined);
    setMoving(false);
  });

  useEffect(() => { line.current = line.current.then(() => drive(place)); }, [place]);
  useEffect(() => { if (refused) line.current = line.current.then(() => turnBack()); }, [refused]);

  return (
    <div
      ref={element}
      className="car"
      data-moving={moving || undefined}
      data-away={(!moving && rest !== 'bay') || undefined}
      style={{ transform: css(parkedPose(index, orientation)) }}
      aria-hidden="true"
    >
      <CarTop category={car.category} color={car.color} />
    </div>
  );
}
