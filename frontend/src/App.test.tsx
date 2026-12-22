import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from './App';
import * as api from './lib/api';
import { drivers, kombi, maverick, opala } from './test/fixtures';
import type { Car } from './types';

vi.mock('./lib/api', async (original) => ({
  ...(await original<typeof api>()),
  getCars: vi.fn(), getDrivers: vi.fn(), getRentals: vi.fn(), getReservations: vi.fn(),
  startRental: vi.fn(), finishRental: vi.fn(), listen: vi.fn(),
}));
const mocked = vi.mocked(api);
let changed: () => void;

const open = async (cars: Car[] = [maverick, opala, kombi], dare = false) => {
  mocked.getCars.mockImplementation(async () => structuredClone(cars));
  mocked.getDrivers.mockResolvedValue(drivers);
  mocked.getRentals.mockResolvedValue([]);
  mocked.getReservations.mockResolvedValue([]);
  mocked.listen.mockImplementation((listener) => { changed = listener; return () => {}; });
  render(<App dare={dare} />);
  await screen.findByRole('region', { name: /Maverick/ });
  return userEvent.setup();
};
const panel = (name: RegExp) => within(screen.getByRole('region', { name }));

afterEach(() => { vi.clearAllMocks(); });

it('abre no carro livre mais perto da revisão e entrega a chave para quem está livre', async () => {
  const user = await open();
  mocked.startRental.mockResolvedValue({} as never);
  expect(panel(/Maverick/).getByRole('radio', { name: /João/ })).toBeDisabled();

  await user.click(screen.getByRole('button', { name: 'Entregar a chave para Maria' }));

  expect(mocked.startRental).toHaveBeenCalledWith('YZA-3456', 3);
  expect(await screen.findByText('Maria saiu com o Maverick.')).toBeInTheDocument();
});

it('recebe o carro com a quilometragem informada', async () => {
  const user = await open();
  mocked.finishRental.mockResolvedValue({} as never);
  await user.click(screen.getByRole('button', { name: /Opala.*na rua/ }));
  await user.click(panel(/Opala/).getByRole('button', { name: 'Receber o carro' }));

  expect(mocked.finishRental).toHaveBeenCalledWith(2, 240);
  expect(await screen.findByText('O Opala voltou e rodou 240 km.')).toBeInTheDocument();
});

it('explica quando o carro está na Oficina', async () => {
  const user = await open();
  await user.click(screen.getByRole('button', { name: /Kombi.*na oficina/ }));
  expect(panel(/Kombi/).getByText(/A Kombi está na Oficina/)).toBeInTheDocument();
  expect(panel(/Kombi/).getByRole('link', { name: 'Abrir a Oficina' })).toHaveAttribute('href', expect.stringContaining('/garagem-oficina/'));
});

it('mostra em português o motivo de uma recusa', async () => {
  const user = await open();
  mocked.startRental.mockRejectedValue(new api.ApiError(400, 'Car or Driver already in use'));
  await user.click(screen.getByRole('button', { name: /Entregar a chave/ }));
  expect(await screen.findByText('Este carro ou este motorista já está em um aluguel.')).toBeInTheDocument();
});

it('no desafio, deixa pedir um segundo carro para quem já está na rua, e o servidor recusa', async () => {
  const withMaria: Car = { ...opala, currentRental: { ...opala.currentRental!, driverId: 3, driverName: 'Maria Silva' } };
  const user = await open([maverick, withMaria, kombi], true);
  mocked.startRental.mockRejectedValue(new api.ApiError(400, 'Car or Driver already in use'));
  const maria = panel(/Maverick/).getByRole('radio', { name: /Maria/ });
  expect(maria).toBeEnabled();
  expect(maria).toBeChecked();

  await user.click(screen.getByRole('button', { name: 'Entregar a chave para Maria' }));
  expect(mocked.startRental).toHaveBeenCalledWith('YZA-3456', 3);
  expect(await screen.findByText('Este carro ou este motorista já está em um aluguel.')).toBeInTheDocument();
});

it('atualiza sozinho quando outro sistema muda um carro', async () => {
  await open();
  mocked.getCars.mockResolvedValue([{ ...maverick, status: 'maintenance' }, opala, kombi]);
  changed();
  expect(await screen.findByRole('button', { name: /Maverick.*na oficina/ })).toBeInTheDocument();
});

it('avisa e deixa tentar de novo quando a Locadora está fora do ar', async () => {
  mocked.getCars.mockRejectedValue(new api.ApiError(503, 'Service Unavailable'));
  mocked.listen.mockReturnValue(() => {});
  render(<App />);
  expect(await screen.findByText(/desligada na central da coruja/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
});
