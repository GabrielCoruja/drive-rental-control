import type { Car, Driver, Rental, Reservation } from '../types';

declare global {
  interface Window {
    GARAGEM?: { api?: string; central?: string; links?: Record<string, string> };
  }
}

interface DemoEngine {
  request(system: string, path: string, options?: RequestInit): Promise<Response>;
  subscribe(listener: () => void): () => void;
}

const { api, central = 'https://gabrielcoruja.github.io/garagem-central/' } = window.GARAGEM ?? {};

/** Desafio do portfólio: "?desafio" no endereço, só na demonstração. */
export const isDare = !api && new URLSearchParams(window.location.search).has('desafio');

/** Sem endereço de API, os quatro sistemas rodam no navegador, com as mesmas rotas e regras. */
let engine: Promise<DemoEngine> | undefined;
const demo = () => {
  const url = new URL('demo/garage.js', new URL(central, document.baseURI)).href;
  engine ??= import(/* @vite-ignore */ url) as Promise<DemoEngine>;
  return engine;
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const options: RequestInit = {
    method,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  };
  const response = api ? await fetch(api + path, options) : await (await demo()).request('rental', path, options);
  const answer = response.status === 204 ? undefined : await response.json();
  if (!response.ok) throw new ApiError(response.status, answer?.message ?? '');
  return answer as T;
}

export const getCars = () => call<Car[]>('/cars');
export const getDrivers = () => call<Driver[]>('/drivers');
export const getRentals = () => call<Rental[]>('/rentals');
export const getReservations = () => call<Reservation[]>('/reservations');
export const startRental = (licensePlateId: string, driverId: number) =>
  call<Rental>('/rentals', 'POST', { licensePlateId, driverId, description: 'job' });
export const finishRental = (driverId: number, distanceKm: number) =>
  call<Rental>(`/rentals/${driverId}`, 'PUT', { distanceKm });
export const createDriver = (fullname: string, email: string) => call<Driver>('/drivers', 'POST', { fullname, email });

/** Chama `listener` quando algo muda no servidor, nesta tela ou em outra. */
export function listen(listener: () => void): () => void {
  if (api) {
    const source = new EventSource(`${api}/stream`);
    source.onmessage = listener;
    return () => source.close();
  }
  let stop = () => {};
  let closed = false;
  demo().then((garage) => { if (!closed) stop = garage.subscribe(listener); }).catch(() => undefined);
  return () => { closed = true; stop(); };
}
