import { useState } from 'react';
import { article, carName, firstName, km, plate, shortDate, since, theCar, TheCar } from '../lib/text';
import type { Car, Driver } from '../types';
import { XRay } from './XRay';

interface CarPanelProps {
  car: Car;
  cars: Car[];
  drivers: Driver[];
  busy: boolean;
  /** No desafio, quem já está com um carro também aparece na lista. */
  dare: boolean;
  onStart: (car: Car, driver: Driver) => void;
  onFinish: (car: Car, distanceKm: number) => void;
}

/** Painel do carro escolhido: o que ele é, como está e o que dá para fazer agora. */
export function CarPanel({ car, cars, drivers, busy, dare, onStart, onFinish }: CarPanelProps) {
  const left = car.nextMaintenanceKm - car.odometerKm;
  return (
    <section className="panel tela" aria-label={`${carName(car.name)}, placa ${plate(car.licensePlateId)}`}>
      <header className="panel__head">
        <h2>{carName(car.name)}</h2>
        <span className="plate"><span className="so-leitor">placa </span>{plate(car.licensePlateId)}</span>
      </header>
      <XRay car={car} />
      <dl className="panel__meters">
        <div><dt>Rodou</dt><dd className="led">{String(car.odometerKm).padStart(6, '0')}</dd></div>
        <div><dt>{left > 0 ? 'Até a revisão' : 'Passou da revisão'}</dt><dd className={left <= 2000 ? 'led' : 'led led--azul'}>{String(Math.abs(left)).padStart(5, '0')}</dd></div>
      </dl>
      {car.status === 'available' && <KeyForm key={car.licensePlateId} car={car} cars={cars} drivers={drivers} busy={busy} dare={dare} onStart={onStart} />}
      {car.status === 'rented' && <ReturnForm key={car.licensePlateId} car={car} busy={busy} onFinish={onFinish} />}
      {car.status === 'maintenance' && (
        <div className="panel__body">
          <p>{TheCar(car.name)} está na Oficina. Quando a revisão terminar, a coruja avisa e {article(car.name) === 'a' ? 'ela volta sozinha' : 'ele volta sozinho'} para a vaga.</p>
          <a className="botao botao--ceramica" href={workshopUrl()}>Abrir a Oficina</a>
        </div>
      )}
      {car.reservations.length > 0 && (
        <ul className="panel__reservations">
          {car.reservations.map((item) => <li key={item.id}><span className="led led--limpo">{shortDate(item.date)}</span> <span>{item.eventName}, para {firstName(item.attendeeName)}</span></li>)}
        </ul>
      )}
    </section>
  );
}

/** Os sistemas são publicados lado a lado. No Docker cada um tem a sua porta, e o endereço vem do config.js. */
const workshopUrl = () => window.GARAGEM?.links?.workshop
  ?? new URL('../garagem-oficina/', new URL(window.GARAGEM?.central ?? '../garagem-central/', document.baseURI)).href;

const DARED = 3; // Maria, a motorista do desafio

function KeyForm({ car, cars, drivers, busy, dare, onStart }: Pick<CarPanelProps, 'car' | 'cars' | 'drivers' | 'busy' | 'dare' | 'onStart'>) {
  const [chosen, setChosen] = useState<number | null>(null);
  const carOf = (driver: Driver) => cars.find((item) => item.currentRental?.driverId === driver.id);
  const free = dare ? drivers : drivers.filter((item) => !carOf(item));
  const driver = free.find((item) => item.id === (chosen ?? (dare ? DARED : null))) ?? free[0];
  return (
    <form className="panel__body" onSubmit={(event) => { event.preventDefault(); if (driver) onStart(car, driver); }}>
      <fieldset className="keys">
        <legend>Quem vai dirigir?</legend>
        {drivers.map((item) => {
          const using = carOf(item);
          return (
            <label key={item.id} className="key">
              <input type="radio" name="driver" value={item.id} checked={driver?.id === item.id} disabled={!dare && Boolean(using)} onChange={() => setChosen(item.id)} />
              <span><strong>{item.fullname}</strong>{using && <small>com {theCar(using.name)}</small>}</span>
            </label>
          );
        })}
      </fieldset>
      <button className="botao" type="submit" disabled={!driver || busy}>
        {driver ? `Entregar a chave para ${firstName(driver.fullname)}` : 'Todos os motoristas estão na rua'}
      </button>
    </form>
  );
}

const MAX_KM = 2000;

function ReturnForm({ car, busy, onFinish }: Pick<CarPanelProps, 'car' | 'busy' | 'onFinish'>) {
  const rental = car.currentRental!;
  const left = car.nextMaintenanceKm - car.odometerKm;
  // Sugere uma viagem comum, ou uma que passe da revisão quando falta pouco para ela.
  const [distance, setDistance] = useState(left > 0 && left < 900 ? left + 60 : 240);
  const after = left - distance;
  return (
    <form className="panel__body" onSubmit={(event) => { event.preventDefault(); onFinish(car, distance); }}>
      <p>Com {rental.driverName}, saiu {since(rental.startDate)}.</p>
      <div className="distance">
        <label htmlFor="distance">Quanto {article(car.name) === 'a' ? 'ela' : 'ele'} rodou?</label>
        <output className="led" htmlFor="distance">{String(distance).padStart(4, '0')}</output>
        <input id="distance" type="range" min="0" max={MAX_KM} step="10" value={distance} aria-valuetext={km(distance)} onChange={(event) => setDistance(Number(event.target.value))} />
      </div>
      <p className={after <= 0 ? 'panel__forecast panel__forecast--due' : 'panel__forecast'} aria-live="polite">
        {after > 0 ? `Ainda sobram ${km(after)} até a revisão.` : 'Passou da revisão. A Oficina vai chamar este carro.'}
      </p>
      <button className="botao" type="submit" disabled={busy}>Receber o carro</button>
    </form>
  );
}
