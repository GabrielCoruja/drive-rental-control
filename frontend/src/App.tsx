import { useState } from 'react';
import { ApiError, finishRental, isDare, startRental } from './lib/api';
import { article, carName, dateTime, explain, firstName, km, plate, shortDate, since, theCar, TheCar } from './lib/text';
import { useGarage } from './lib/useGarage';
import type { Car, Driver } from './types';
import { CarPanel } from './components/CarPanel';
import { Yard, type Refusal } from './yard/Yard';

/** O que vale a pena experimentar com o carro escolhido. */
function hintFor(car: Car): string {
  const left = car.nextMaintenanceKm - car.odometerKm;
  if (car.status === 'maintenance') return 'Abra a Oficina em outra aba e termine a revisão. O carro volta para a vaga nesta tela, sem recarregar.';
  if (left > 0 && left <= 2000) return `Faltam só ${km(left)} para a revisão ${article(car.name) === 'a' ? 'da' : 'do'} ${carName(car.name)}. Alugue, devolva rodando mais que isso e veja a Oficina chamar o carro.`;
  return 'Cada chave entregue e cada devolução viram uma mensagem. A Oficina lê a quilometragem e decide quando o carro precisa parar.';
}

/** dare: no desafio do portfólio, dá para pedir um segundo carro para quem já está na rua. Quem recusa é o servidor. */
export function App({ dare = isDare }: { dare?: boolean }) {
  const { garage, error, refresh } = useGarage();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  if (!garage) {
    return (
      <main className="page page--waiting">
        <h1 className="cartaz">O pátio, visto de cima</h1>
        <p className="abre" role="status">{error ? explain(error) : 'Acendendo as luzes do pátio.'}</p>
        {error !== null && <button type="button" className="botao botao--vidro" onClick={refresh}>Tentar de novo</button>}
      </main>
    );
  }

  const { cars, drivers, rentals, reservations } = garage;
  // Abre no carro livre mais perto da revisão: é o que mostra mais rápido a conversa com a Oficina.
  const suggestion = [...cars].filter((car) => car.status === 'available').sort((a, b) => (a.nextMaintenanceKm - a.odometerKm) - (b.nextMaintenanceKm - b.odometerKm))[0] ?? cars[0];
  const car = cars.find((item) => item.licensePlateId === selected) ?? suggestion;
  const outside = cars.filter((item) => item.status === 'rented');
  const count = (status: Car['status']) => String(cars.filter((item) => item.status === status).length).padStart(2, '0');

  // No celular o painel fica abaixo do pátio, então a página acompanha: painel ao escolher, pátio ao agir.
  const show = (id: string, block: ScrollLogicalPosition) => {
    if (window.matchMedia?.('(max-width: 1080px)').matches) document.getElementById(id)?.scrollIntoView({ block });
  };

  async function run(action: () => Promise<unknown>, done: string, onRefused?: () => void) {
    setBusy(true);
    try {
      await action();
      setNotice({ text: done });
      show('yard', 'start');
    } catch (failure) {
      if (!(failure instanceof ApiError)) console.error(failure);
      setNotice({ text: explain(failure), bad: true });
      if (failure instanceof ApiError && failure.status === 400) onRefused?.();
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  const choose = (id: string) => {
    setSelected(id);
    setNotice(null);
    show('panel', 'nearest');
  };
  const start = (item: Car, driver: Driver) => {
    setSelected(item.licensePlateId);
    run(() => startRental(item.licensePlateId, driver.id), `${firstName(driver.fullname)} saiu com ${theCar(item.name)}.`, () => {
      setRefusal((last) => ({ licensePlateId: item.licensePlateId, turn: (last?.turn ?? 0) + 1 }));
      show('yard', 'start');
    });
  };
  const finish = (item: Car, distance: number) => {
    setSelected(item.licensePlateId);
    run(() => finishRental(item.currentRental!.driverId, distance), `${TheCar(item.name)} voltou e rodou ${km(distance)}.`);
  };

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1 className="cartaz">O pátio, visto de cima</h1>
          <p className="abre">Clássicos brasileiros convertidos para elétricos. Toque em um carro para entregar a chave ou receber de volta.</p>
        </div>
        <dl className="board tela">
          <div><dt>na vaga</dt><dd className="led led--azul">{count('available')}</dd></div>
          <div><dt>na rua</dt><dd className="led">{count('rented')}</dd></div>
          <div><dt>na Oficina</dt><dd className="led led--vermelho">{count('maintenance')}</dd></div>
        </dl>
      </div>

      <div className="stage">
        <div id="yard" className="stage__yard">
          <Yard cars={cars} selected={car.licensePlateId} refusal={refusal} onSelect={choose} />
          <p className={`notice ${notice?.bad ? 'notice--bad' : ''}`} role="status">{notice?.text}</p>
          <p className="hint">{hintFor(car)}</p>
        </div>
        <div id="panel" className="stage__side">
          <CarPanel car={car} cars={cars} drivers={drivers} busy={busy} dare={dare} onStart={start} onFinish={finish} />
        </div>
      </div>

      <div className="below">
        <section>
          <h2 className="subtitulo">Na rua agora</h2>
          {outside.length === 0 ? <p>Todos os carros estão em casa.</p> : (
            <ul className="slips">
              {outside.map((item) => (
                <li key={item.licensePlateId}>
                  <button type="button" onClick={() => { choose(item.licensePlateId); }}>
                    <strong>{carName(item.name)}</strong>
                    <span>{item.currentRental!.driverName}, saiu {since(item.currentRental!.startDate)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="subtitulo">Reservas dos encontros</h2>
          {reservations.length === 0 ? <p>Quem se inscreve em um encontro pode pedir um carro da frota. O pedido chega aqui sozinho.</p> : (
            <ul className="slips">
              {reservations.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => { choose(item.licensePlateId); }}>
                    <strong>{shortDate(item.date)}, {carName(item.carName)}</strong>
                    <span>{item.eventName}, para {firstName(item.attendeeName)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <owl-mail system="rental" limit="4" empty="Entregue uma chave para a coruja levar a primeira mensagem." />
      </div>

      <section className="history">
        <h2 className="subtitulo" id="history-title">Movimento</h2>
        <div className="history__scroll" role="region" aria-labelledby="history-title" tabIndex={0}>
          <table>
            <thead><tr><th>Carro</th><th>Motorista</th><th>Saiu</th><th>Voltou</th><th>Rodou</th></tr></thead>
            <tbody>
              {rentals.slice(0, 8).map((item) => (
                <tr key={item.id}>
                  <td><strong>{carName(item.carName)}</strong> {plate(item.licensePlateId)}</td>
                  <td>{item.driverName}</td>
                  <td>{dateTime(item.startDate)}</td>
                  <td>{item.endDate ? dateTime(item.endDate) : 'está na rua'}</td>
                  <td>{item.distanceKm === null ? '' : km(item.distanceKm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="foot">
        <p>Tela em React e TypeScript, API em Node.js e Express, MySQL e RabbitMQ. <a href="https://github.com/GabrielCoruja/drive-rental-control">Código no GitHub</a></p>
        <p>Um projeto de <a href="https://gabrielcoruja.github.io/">Gabriel Dalseco</a></p>
      </footer>
    </main>
  );
}
