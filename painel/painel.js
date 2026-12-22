/*
  Painel da central. Lê o estado das filas, da demonstração ou do servidor, e transforma em desenho:
  cartões dos sistemas, cápsulas nos tubos, conversas e fila de erros.
*/
import { describe, statusName, SYSTEM_NAME } from '../ui/describe.js';
import { config, isDemo, links, openSource, repository } from '../ui/source.js';
import { createAsk, Impossible, SCENES } from './cenas.js';
import { openOwl } from './coruja.js';
import { Tubes } from './tubos.js';

const TOOLS = {
  rental: 'Node, Express, MySQL', workshop: 'Java, Spring, PostgreSQL', store: 'Java, Spring, PostgreSQL', meets: 'Java, Spring, MySQL',
};
// Como a gente fala de cada um: a Loja voltou, os Encontros voltaram.
const TALK = {
  rental: ['A Locadora', 'voltou', 'saiu do ar', 'a Locadora ligar'], workshop: ['A Oficina', 'voltou', 'saiu do ar', 'a Oficina ligar'],
  store: ['A Loja', 'voltou', 'saiu do ar', 'a Loja ligar'], meets: ['Os Encontros', 'voltaram', 'saíram do ar', 'os Encontros ligarem'],
};
const SYSTEMS = Object.keys(SYSTEM_NAME);
const STORIES = 8;
const $ = (selector, root = document) => root.querySelector(selector);
const map = $('.map');
const news = $('.news');
const escape = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const two = (value) => String(Math.min(value, 99)).padStart(2, '0');
const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// ---------- Cartões ----------
map.insertAdjacentHTML('beforeend', SYSTEMS.map((name) => `
  <article class="station" data-system="${name}">
    <a class="station__screen" href="${links[name]}"><img src="./painel/telas/${name}.webp" alt="" width="640" height="400" /><span class="so-leitor">Abrir ${SYSTEM_NAME[name]}</span></a>
    <div class="station__info">
      <div><h2>${SYSTEM_NAME[name]}</h2><p>${TOOLS[name]}, <a href="${repository(name)}">código</a></p></div>
      ${isDemo ? `<label class="power"><input type="checkbox" role="switch" checked aria-label="Ligar ${SYSTEM_NAME[name]}" /><span></span></label>` : '<span class="lampada lampada--ok station__lamp">on</span>'}
    </div>
    <p class="station__queue"><span class="led led--limpo" aria-hidden="true">00</span> <span class="station__waiting">na fila</span></p>
  </article>`).join(''));
const station = (name) => $(`.station[data-system="${name}"]`);

// ---------- Desenho das mensagens ----------
let owl = { pass() {}, watch() {} };
openOwl($('.owl')).then((ready) => { owl = ready; });
const tubes = new Tubes(map, { onPass: (from, to) => owl.pass(from, to) });
const known = new Map(); // situação que já está desenhada, por mensagem e destino

const flash = (name, how) => {
  const card = station(name);
  card.classList.remove('is-ok', 'is-bad');
  void card.offsetWidth; // recomeça a animação mesmo que a anterior não tenha acabado
  card.classList.add(how);
};

function drawMessages(state, opening) {
  for (const message of state.messages) {
    if (message.to.length === 0 && !known.has(message.id)) {
      known.set(message.id, 'alone');
      if (!opening) { owl.watch(message.from); tubes.add(message.id, { from: message.from, to: null }); }
    }
    for (const target of message.to) {
      const id = `${message.id}:${target.name}`;
      const before = known.get(id);
      const now = `${target.status}:${target.attempts}`;
      if (before === now) continue;
      known.set(id, now);
      const over = ['done', 'dropped', 'dead'].includes(target.status);
      if (opening && over) continue;
      if (!tubes.has(id) && !(before && over)) {
        // Recado devolvido da fila de erros sai da coruja, e não de quem escreveu.
        tubes.add(id, opening || before ? { to: target.name } : { from: message.from, to: target.name });
        if (!opening && !before) owl.watch(message.from);
      }
      if (target.status === 'done') tubes.settle(id, 'done', () => flash(target.name, 'is-ok'));
      if (target.status === 'retrying') { tubes.settle(id, 'retry'); flash(target.name, 'is-bad'); }
      if (target.status === 'dead') tubes.settle(id, 'dead', () => flash(target.name, 'is-bad'));
      if (target.status === 'dropped') tubes.settle(id, 'done');
    }
  }
}

function drawStations(state) {
  SYSTEMS.forEach((name) => {
    const card = station(name);
    const on = state.power[name] !== false;
    const waiting = state.queues[name]?.length ?? 0;
    card.toggleAttribute('data-off', !on);
    tubes.setPower(name, on);
    const power = $('.power input', card);
    if (power) power.checked = on;
    const lamp = $('.station__lamp', card);
    if (lamp) { lamp.textContent = on ? 'on' : 'off'; lamp.className = `lampada station__lamp ${on ? 'lampada--ok' : 'lampada--nao'}`; }
    $('.station__queue .led', card).textContent = two(waiting);
    $('.station__waiting', card).textContent = on ? 'na fila' : `na fila, esperando ${TALK[name][3]}`;
    card.toggleAttribute('data-waiting', waiting > 0);
  });
}

// ---------- Conversas ----------
const open = new Set();
const seconds = (ms) => (ms < 950 ? 'junto' : `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s depois`);
const color = (json) => escape(json)
  .replace(/^(\s*)&#34;([^&]+)&#34;:/gm, '$1<i>$2</i>:')
  .replace(/: (&#34;.*?&#34;)(,?)$/gm, ': <u>$1</u>$2')
  .replace(/: (-?[\d.]+|true|false|null)(,?)$/gm, ': <b>$1</b>$2');
const envelope = ({ from, to, ...message }) => JSON.stringify(message, null, 2);
const outcome = (message) => {
  if (!message.to.length) return ['alone', 'ninguém precisa ler'];
  const { status, attempts } = message.to[0];
  return [status, status === 'retrying' ? `falhou, tentativa ${attempts} de 3` : statusName(status)];
};

function storyHtml(messages) {
  const start = Date.parse(messages[0].time);
  return messages.map((message, i) => {
    const { title, text } = describe(message);
    const [status, words] = outcome(message);
    const target = message.to.map(({ name }) => SYSTEM_NAME[name]).join(', ');
    return `<li data-status="${status}">
      <button type="button" aria-expanded="${open.has(message.id)}" data-message="${message.id}">
        <span class="step__way">${SYSTEM_NAME[message.from]}${target ? ` <span aria-hidden="true">›</span><span class="so-leitor"> para </span> ${target}` : ''}</span>
        <span class="step__text"><strong>${escape(title)}</strong> ${escape(text)}</span>
        <span class="step__when">${i === 0 ? clock.format(new Date(start)) : seconds(Date.parse(message.time) - start)}</span>
        <span class="step__state">${words}</span>
      </button>
      ${open.has(message.id) ? `<pre class="console" tabindex="0" aria-label="Mensagem completa">${color(envelope(message))}</pre>${message.to[0]?.error ? `<p class="step__error">Erro ao ler: ${escape(message.to[0].error)}</p>` : ''}` : ''}
    </li>`;
  }).join('');
}

const drawn = new Map(); // texto que cada conversa já tem na tela
function drawStories(state) {
  const groups = new Map();
  state.messages.forEach((message) => groups.set(message.correlationid, [...(groups.get(message.correlationid) ?? []), message]));
  const latest = [...groups.entries()].slice(-STORIES).reverse();
  const list = $('.stories');
  $('.stories__none').hidden = latest.length > 0;
  const wanted = new Set(latest.map(([id]) => id));
  [...list.children].forEach((node) => { if (!wanted.has(node.dataset.story)) { node.remove(); drawn.delete(node.dataset.story); } });
  latest.forEach(([id, messages], i) => {
    let node = [...list.children].find((item) => item.dataset.story === id);
    if (!node) {
      node = Object.assign(document.createElement('li'), { className: 'story' });
      node.dataset.story = id;
      node.innerHTML = '<ol></ol>';
    }
    if (list.children[i] !== node) list.insertBefore(node, list.children[i] ?? null);
    const html = storyHtml(messages);
    if (drawn.get(id) === html) return;
    drawn.set(id, html);
    const focused = node.contains(document.activeElement) ? document.activeElement.dataset.message : null;
    node.firstElementChild.innerHTML = html;
    if (focused) $(`[data-message="${focused}"]`, node)?.focus();
  });
}

let last = null;
$('.stories').addEventListener('click', ({ target }) => {
  const id = target.closest('[data-message]')?.dataset.message;
  if (!id) return;
  if (!open.delete(id)) open.add(id);
  drawStories(last);
});

// ---------- Fila de erros ----------
let shownErrors = '';
function drawErrors(state) {
  const html = SYSTEMS.filter((name) => state.dead[name]?.length).map((name) => {
    const errors = state.dead[name].map(({ id }) => state.messages.find((message) => message.id === id)?.to.find((target) => target.name === name)?.error).filter(Boolean);
    const count = state.dead[name].length;
    return `<li><strong>${SYSTEM_NAME[name]}, ${count === 1 ? '1 recado' : `${count} recados`}</strong>
      ${errors[0] ? `<code>${escape(errors[0])}</code>` : ''}
      <div><button type="button" class="botao botao--menor" data-dead="retry" data-system="${name}">Tentar de novo</button><button type="button" class="botao botao--menor botao--vidro" data-dead="drop" data-system="${name}">Descartar</button></div></li>`;
  }).join('');
  if (html === shownErrors) return;
  shownErrors = html;
  $('.errors ul').innerHTML = html;
  $('.errors__none').hidden = html !== '';
  $('.errors').toggleAttribute('data-full', html !== '');
}

// ---------- Tudo junto ----------
const say = (text, bad = false) => { news.textContent = text; news.classList.toggle('news--bad', bad); };

async function start() {
  const source = await openSource();
  const request = isDemo ? source.request : (system, path, options) => fetch(config.apis[system] + path, options);
  const ask = createAsk(request);
  document.querySelectorAll('.only-demo').forEach((node) => { node.hidden = !isDemo; });

  const paint = (opening = false) => {
    last = source.snapshot();
    drawStations(last);
    drawMessages(last, opening);
    drawStories(last);
    drawErrors(last);
  };
  paint(true);
  source.subscribe(() => paint());

  const act = {
    ...Object.fromEntries(Object.entries(SCENES).map(([name, scene]) => [name, () => scene(ask)])),
    async broken() {
      await source.sendBrokenMessage();
      return 'Saiu um pedido sem a lista de peças. A Oficina vai tentar ler três vezes antes de desistir.';
    },
    async reset() {
      known.clear();
      await source.reset();
      return 'Tudo de volta ao começo: carros, peças, encontros e filas.';
    },
  };
  document.addEventListener('click', async ({ target }) => {
    const button = target.closest('[data-act], [data-dead]');
    if (!button) return;
    button.disabled = true;
    try {
      if (button.dataset.dead) {
        const { dead, system } = button.dataset;
        await (dead === 'retry' ? source.retryDead(system) : source.dropDead(system));
        say(dead === 'retry' ? 'O recado voltou para a fila. Se o defeito continuar, ele volta para cá.' : 'Recado descartado.');
      } else {
        say(await act[button.dataset.act]());
      }
    } catch (failure) {
      if (failure instanceof Impossible) say(failure.message, true);
      else if (failure.status === 503) say(`${TALK[failure.system][0]} ${TALK[failure.system][2]}, então este pedido não entra. Já os recados dos outros sistemas ficam guardados na fila.`, true);
      else { console.error(failure); say('Não deu certo. Espere um pouco e tente de novo.', true); }
    } finally {
      button.disabled = false;
    }
  });

  map.addEventListener('change', async ({ target }) => {
    const name = target.closest('.station')?.dataset.system;
    if (!name) return;
    const waiting = last.queues[name].length;
    await source.setPower(name, target.checked);
    say(target.checked
      ? `${TALK[name][0]} ${TALK[name][1]}. ${waiting ? `${waiting === 1 ? 'O recado que esperava entra' : `Os ${waiting} recados que esperavam entram`} agora, em ordem.` : 'Nenhum recado esperava.'}`
      : `${TALK[name][0]} ${TALK[name][2]}. Os outros continuam trabalhando, e os recados para lá esperam na fila.`);
  });
}

start().catch((error) => { console.error(error); say('A central não respondeu. Recarregue a página em alguns segundos.', true); });
