import type { ConsumedEvents } from '../events/GarageEvents';
import CarRepository from '../repositories/Car/CarRepository';

/** A Oficina decide quando o carro para. A Locadora só obedece. */
class MaintenanceUseCase {
  constructor(private cars: CarRepository) {}

  /** Se alguém alugou o carro antes de o aviso chegar, ele entra em revisão quando voltar. */
  public async opened(data: ConsumedEvents['maintenance.opened']): Promise<void> {
    await this.cars.updateFleet(data.licensePlateId, { maintenanceOrder: data.serviceOrderId });
  }

  public async finished(data: ConsumedEvents['maintenance.finished']): Promise<void> {
    await this.cars.updateFleet(data.licensePlateId, {
      maintenanceOrder: null,
      nextMaintenanceKm: data.nextAtKm,
    });
  }
}

export default MaintenanceUseCase;
