import { ModelStatic } from 'sequelize';
import type { IEventPublisher, PublishedEvents } from '../../domain/events/GarageEvents';
import type { OutboxModel } from '../persistence/database/models/MessageModels';
import { Envelope, wrap } from './Envelope';

const BATCH = 50;

/** Caixa de saída: grava a mensagem no banco, na mesma transação da mudança, e envia depois. */
class Outbox implements IEventPublisher {
  constructor(private outboxModel: ModelStatic<OutboxModel>) { }

  async publish<T extends keyof PublishedEvents>(type: T, data: PublishedEvents[T]): Promise<void> {
    const envelope = wrap(type, data);
    await this.outboxModel.create({ id: envelope.id, type, payload: JSON.stringify(envelope) });
  }

  /** Envia o que está esperando, em ordem. Só marca como enviada depois que o RabbitMQ confirma. */
  async flush(send: (envelope: Envelope) => Promise<void>): Promise<number> {
    const waiting = await this.outboxModel.findAll({
      where: { sentAt: null }, order: [['sequence', 'ASC']], limit: BATCH,
    });
    for (const message of waiting) {
      await send(JSON.parse(message.payload));
      await message.update({ sentAt: new Date() });
    }
    return waiting.length;
  }
}

export default Outbox;
