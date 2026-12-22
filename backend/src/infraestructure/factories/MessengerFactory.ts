import { connect } from 'amqplib';
import MaintenanceUseCase from '../../domain/usecase/MaintenanceUseCase';
import Inbox, { Handlers } from '../messaging/Inbox';
import Messenger from '../messaging/Messenger';
import { InboxModel } from '../persistence/database/models/MessageModels';
import { reservationUseCase } from './ReservationFactory';
import { carRepository, changes, outbox, unitOfWork } from './shared';

const maintenanceUseCase = new MaintenanceUseCase(carRepository);

const handlers: Handlers = {
  'maintenance.opened': (data) => maintenanceUseCase.opened(data),
  'maintenance.finished': (data) => maintenanceUseCase.finished(data),
  'registration.created': (data) => reservationUseCase.registrationCreated(data),
  'registration.cancelled': (data) => reservationUseCase.registrationCancelled(data),
};

export const inbox = new Inbox(InboxModel, unitOfWork, handlers);

const url = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';
const messenger = new Messenger(() => connect(url), outbox, inbox);
changes.subscribe(() => messenger.kick());

export default messenger;
