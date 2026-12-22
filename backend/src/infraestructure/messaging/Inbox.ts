import { ModelStatic } from 'sequelize';
import type { ConsumedEvents } from '../../domain/events/GarageEvents';
import IUnitOfWork from '../../domain/repositories/IUnitOfWork';
import type { InboxModel } from '../persistence/database/models/MessageModels';
import { Envelope, inConversation } from './Envelope';

export type Handlers = {
  [T in keyof ConsumedEvents]: (data: ConsumedEvents[T]) => Promise<void>;
};

/** Trata cada mensagem uma vez só, mesmo que o RabbitMQ entregue de novo. */
class Inbox {
  constructor(
    private inboxModel: ModelStatic<InboxModel>,
    private unitOfWork: IUnitOfWork,
    private handlers: Handlers,
  ) { }

  async receive(envelope: Envelope): Promise<void> {
    const handler = this.handlers[envelope.type as keyof Handlers] as
      ((data: unknown) => Promise<void>) | undefined;
    if (!handler) throw new Error(`No handler for ${envelope.type}`);

    await this.unitOfWork.run(async () => {
      if (await this.inboxModel.count({ where: { id: envelope.id } })) return;
      await this.inboxModel.create({ id: envelope.id, type: envelope.type });
      await inConversation(envelope.correlationid, () => handler(envelope.data));
    });
  }
}

export default Inbox;
