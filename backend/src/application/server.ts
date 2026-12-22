import app from './app';
import messenger from '../infraestructure/factories/MessengerFactory';

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => console.log(`Listening on port ${PORT}`));
messenger.start();

/** Ao receber o sinal de parada, termina o que está no meio antes de sair. */
const shutdown = async () => {
  await messenger.stop();
  server.closeAllConnections();
  server.close(() => process.exit(0));
};

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
