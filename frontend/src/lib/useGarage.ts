import { useCallback, useEffect, useState } from 'react';
import type { Car, Driver, Rental, Reservation } from '../types';
import * as api from './api';

export interface Garage {
  cars: Car[];
  drivers: Driver[];
  rentals: Rental[];
  reservations: Reservation[];
}

/** Dados do pátio, atualizados sempre que o servidor avisa que algo mudou. */
export function useGarage() {
  const [garage, setGarage] = useState<Garage | null>(null);
  const [error, setError] = useState<unknown>(null);

  const refresh = useCallback(async () => {
    try {
      const [cars, drivers, rentals, reservations] = await Promise.all([api.getCars(), api.getDrivers(), api.getRentals(), api.getReservations()]);
      // A vaga de cada carro é fixa: a ordem segue a placa.
      cars.sort((a, b) => a.licensePlateId.localeCompare(b.licensePlateId));
      setGarage({ cars, drivers, rentals, reservations });
      setError(null);
    } catch (failure) {
      setError(failure);
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Várias mudanças seguidas viram uma busca só.
    const soon = () => { clearTimeout(timer); timer = setTimeout(refresh, 60); };
    soon();
    const stop = api.listen(soon);
    return () => { clearTimeout(timer); stop(); };
  }, [refresh]);

  return { garage, error, refresh };
}
