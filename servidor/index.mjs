/* Servidor da central: entrega o painel e conta, em tempo real, o que acontece no RabbitMQ. */
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Mail } from './correio.mjs';
import { Journal } from './diario.mjs';
import { CONSUMERS } from './topologia.mjs';

const { PORT = 3000, RABBITMQ_URL = 'amqp://guest:guest@localhost:5672', PUBLIC_HOST = 'http://localhost' } = process.env;
const FOLDERS = { rental: 'garagem-locadora', workshop: 'garagem-oficina', store: 'garagem-loja', meets: 'garagem-encontros' };
const names = Object.keys(CONSUMERS);
const at = (first) => Object.fromEntries(names.map((name, i) => [name, `${PUBLIC_HOST}:${first + i}`]));
const [apis, screens] = [at(3001), at(8081)];

const viewers = new Set();
let timer;
const changed = () => { timer ??= setTimeout(() => { timer = undefined; viewers.forEach((viewer) => viewer.write('data: changed\n\n')); }, 40); };

const journal = new Journal();
const mail = new Mail(RABBITMQ_URL, journal, changed);
mail.run();

const app = express();
app.disable('x-powered-by');
// As telas dos outros sistemas vivem em outras portas e usam os componentes e a API daqui.
app.use((_request, response, next) => { response.set('Access-Control-Allow-Origin', '*'); next(); });

app.get('/config.js', (_request, response) => {
  const links = Object.fromEntries(names.map((name) => [name, `${screens[name]}/`]));
  response.type('js').send(`window.GARAGEM = ${JSON.stringify({ api: true, apis, links })};`);
});
app.get('/health', (_request, response) => { response.status(mail.channel ? 200 : 503).json({ status: mail.channel ? 'UP' : 'DOWN' }); });
app.get('/api/state', (_request, response) => { response.json(journal.snapshot()); });
app.get('/api/stream', (request, response) => {
  response.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }).write(': ok\n\n');
  viewers.add(response);
  const beat = setInterval(() => response.write(': ping\n\n'), 25_000);
  request.on('close', () => { clearInterval(beat); viewers.delete(response); });
});
const connected = (_request, response, next) => (mail.channel ? next() : response.status(503).json({ message: 'RabbitMQ fora do ar' }));
app.post('/api/broken', connected, (_request, response) => { mail.sendBroken(); response.status(202).json({}); });
app.post('/api/dead/:name/:action', connected, async (request, response) => {
  const { name, action } = request.params;
  const work = { retry: () => mail.retryDead(name), drop: () => mail.dropDead(name) }[action];
  if (!names.includes(name) || !work) return response.status(404).json({ message: 'Não existe' });
  await work();
  return response.json({});
});
Object.entries(FOLDERS).forEach(([name, folder]) => app.get(`/${folder}`, (_request, response) => response.redirect(screens[name])));

const root = fileURLToPath(new URL('../', import.meta.url));
['ui', 'pecas', 'painel', 'lado-a-lado', 'contratos'].forEach((folder) => app.use(`/${folder}`, express.static(`${root}${folder}`)));
app.get(['/', '/index.html'], (_request, response) => response.sendFile(`${root}index.html`));
app.get('/favicon.svg', (_request, response) => response.sendFile(`${root}favicon.svg`));

const server = app.listen(PORT, () => console.log(`Central em ${PUBLIC_HOST}:${PORT}`));
process.on('SIGTERM', () => { viewers.forEach((viewer) => viewer.end()); server.close(() => process.exit(0)); });
