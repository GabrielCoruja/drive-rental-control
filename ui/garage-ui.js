/*
  Componentes comuns da Garagem Coruja, iguais no React e no Angular:

    <garage-bar current="store"></garage-bar>   barra com os quatro sistemas
    <owl-mail system="store"></owl-mail>        últimas mensagens que a coruja trouxe e levou

  Usam as cores e as letras do Ninho, que a página já carrega.
*/
import { openSource, links, repository, isDemo } from './source.js';
import { describe, statusName, SYSTEM_NAME } from './describe.js';

const EYES = `<svg viewBox="0 0 64 46" aria-hidden="true"><path fill="#eceff6" d="M5 3C14 11 23 13 32 13S50 11 59 3C62 12 62 31 57 40Q55 43 51 43H13Q9 43 7 40C2 31 2 12 5 3Z"/><path fill="#05070f" d="M19 13.5A13 13 0 0 1 32 21 13 13 0 0 1 45 13.5 13 13 0 0 1 41 38.5Q32 37 23 38.5A13 13 0 0 1 19 13.5Z"/><g fill="#ffa51f" class="eyes"><circle cx="19.5" cy="26" r="8.2"/><circle cx="44.5" cy="26" r="8.2"/></g><g fill="#05070f"><circle cx="19.5" cy="26" r="3.4"/><circle cx="44.5" cy="26" r="3.4"/></g><path fill="#ff5c1a" d="M32 25l4 4.5-4 7.5-4-7.5z"/></svg>`;

const BASE = `
  *, *::before, *::after { box-sizing: border-box; }
  :host { color-scheme: dark; }
  a, button { color: inherit; font: inherit; }
  :focus-visible { outline: 3px solid #ffa51f; outline-offset: 3px; border-radius: 6px; }
  .led { font: 900 30px/1 var(--fonte-led); font-variation-settings: "ROND" 100; color: #ffa51f; }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`;

const flying = (state) => state.messages.reduce((sum, message) => sum + message.to.filter((target) => ['flying', 'retrying'].includes(target.status)).length, 0);

class GarageBar extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const current = this.getAttribute('current');
    const item = (name) => `<li><a href="${links[name]}" ${name === current ? 'aria-current="page"' : ''}>${SYSTEM_NAME[name]}</a></li>`;
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>${BASE}
        :host { display: block; position: relative; z-index: 60; }
        .bar { background: #05070f; color: #dfe6fb; font: 550 .9688rem/1.2 var(--fonte-texto); box-shadow: 0 1px 0 rgb(160 185 255 / .18); }
        .row { width: min(var(--largura), 100% - 2 * var(--margem)); margin-inline: auto; min-height: 60px; display: flex; align-items: center; gap: 10px 30px; }
        .brand { display: inline-flex; align-items: center; gap: 11px; text-decoration: none; font: 600 1rem/1 var(--fonte-titulo); letter-spacing: -.015em; white-space: nowrap; }
        .brand svg { width: 38px; height: 28px; flex: none; }
        ul { display: flex; gap: 4px; margin: 0; padding: 0; list-style: none; }
        li a { display: flex; align-items: center; min-height: 60px; padding: 0 13px; text-decoration: none; position: relative; }
        li a::after { content: ""; position: absolute; inset: auto 13px 0; height: 3px; border-radius: 3px 3px 0 0; background: #ffa51f; transform: scaleX(0); transition: transform .18s; }
        li a:hover::after { transform: scaleX(.4); }
        li a[aria-current]::after { transform: none; box-shadow: 0 0 14px #ffa51f; }
        li a[aria-current] { color: #fff; }
        .end { margin-left: auto; display: flex; align-items: center; gap: 20px; }
        .central { display: inline-flex; align-items: center; gap: 12px; min-height: 44px; text-decoration: none; white-space: nowrap; }
        .central:hover span:first-child { text-decoration: underline; text-underline-offset: .4em; }
        .count { display: grid; place-items: center; min-width: 48px; height: 36px; border-radius: 9px; background: #11172f; box-shadow: inset 0 0 0 1px rgb(160 185 255 / .18); }
        .count[data-live] { background: rgb(255 165 31 / .2); box-shadow: inset 0 0 0 1px #ffa51f; }
        details { position: relative; }
        summary { cursor: pointer; list-style: none; min-height: 44px; display: flex; align-items: center; text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: .3em; color: #b6c2f0; }
        summary::-webkit-details-marker { display: none; }
        .note { position: absolute; right: 0; top: calc(100% + 8px); width: min(340px, 84vw); padding: 18px 20px; border-radius: 16px; background: #11172f; color: #dfe6fb; font: 400 .9375rem/1.5 var(--fonte-texto); box-shadow: 0 0 0 1px rgb(160 185 255 / .26), 0 24px 60px rgb(0 0 0 / .5); }
        .note p { margin: 0 0 10px; } .note p:last-child { margin: 0; }
        .menu { display: none; }
        @media (max-width: 1020px) {
          .menu { display: inline-flex; align-items: center; justify-content: center; order: 3; min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; background: #11172f; box-shadow: inset 0 0 0 1.5px rgb(160 185 255 / .26); cursor: pointer; }
          .row { flex-wrap: wrap; }
          nav { display: none; order: 4; width: 100%; padding-bottom: 14px; }
          :host([open]) nav { display: block; }
          ul { flex-direction: column; }
          li a { min-height: 48px; padding: 0; font: 600 1.25rem/1.1 var(--fonte-titulo); }
          li a::after { inset: 14px auto 14px -14px; width: 3px; height: auto; transform: scaleY(0); }
          li a:hover::after { transform: none; }
          details { display: none; }
        }
        @media (max-width: 480px) { .brand span { display: none; } .end { gap: 12px; } .row { gap: 10px 12px; } }
        @media (max-width: 380px) { .long { display: none; } }
      </style>
      <div class="bar"><div class="row">
        <a class="brand" href="${links.central}">${EYES}<span>Garagem Coruja</span></a>
        <button class="menu" type="button" aria-expanded="false" aria-controls="systems">Sistemas</button>
        <nav id="systems" aria-label="Sistemas da garagem"><ul>${Object.keys(SYSTEM_NAME).map(item).join('')}</ul></nav>
        <div class="end">
          ${isDemo ? `<details><summary>Demonstração</summary><div class="note"><p>Os servidores e a fila desta página estão simulados no seu navegador. Abra dois sistemas em abas diferentes e veja um reagir ao outro.</p><p>As regras e as mensagens são as mesmas do código. <a href="${repository(current)}">Ver no GitHub</a></p></div></details>` : ''}
          <a class="central" href="${links.central}" ${current === 'central' ? 'aria-current="page"' : ''}><span>Central<span class="long"> da coruja</span></span><span class="count"><span class="led" aria-hidden="true">00</span></span></a>
        </div>
      </div></div>`;
    const menu = this.shadowRoot.querySelector('.menu');
    menu.addEventListener('click', () => { menu.setAttribute('aria-expanded', String(this.toggleAttribute('open'))); });
    this.follow();
  }

  async follow() {
    const count = this.shadowRoot.querySelector('.count');
    const link = this.shadowRoot.querySelector('.central');
    try {
      const source = await openSource();
      const paint = () => {
        const total = flying(source.snapshot());
        count.firstElementChild.textContent = String(Math.min(total, 99)).padStart(2, '0');
        count.toggleAttribute('data-live', total > 0);
        link.setAttribute('aria-label', `Central da coruja, ${total} ${total === 1 ? 'mensagem' : 'mensagens'} a caminho`);
      };
      source.subscribe(paint);
      paint();
    } catch { count.hidden = true; }
  }
}

class OwlMail extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.system = this.getAttribute('system');
    this.seen = new Set();
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>${BASE}
        :host { display: block; }
        .mail { background: #05070f; color: #dfe6fb; border-radius: var(--canto-tela, 22px); box-shadow: inset 0 0 0 1px rgb(160 185 255 / .18); overflow: hidden; }
        header { display: flex; align-items: center; gap: 12px; padding: 18px 22px 14px; }
        header svg { width: 40px; height: 29px; flex: none; }
        h2 { margin: 0; font: 600 1.125rem/1.1 var(--fonte-titulo); letter-spacing: -.015em; }
        a.more { margin-left: auto; font: 500 .9375rem/1.2 var(--fonte-texto); text-underline-offset: .3em; white-space: nowrap; }
        ol { margin: 0; padding: 0; list-style: none; }
        li { display: grid; grid-template-columns: 96px 1fr auto; gap: 2px 14px; align-items: baseline; padding: 13px 22px; border-top: 1px solid rgb(160 185 255 / .14); font: 400 .9688rem/1.4 var(--fonte-texto); }
        li.new { animation: arrive 1.2s ease-out; }
        @keyframes arrive { from { background: rgb(255 165 31 / .34); } }
        .way { color: #93a3d6; font-size: .875rem; }
        strong { font-weight: 650; display: block; color: #fff; }
        code { display: none; grid-column: 2 / -1; font: 400 .8125rem/1.5 var(--fonte-codigo); color: #ffa51f; }
        :host([code]) code { display: block; }
        .state { font-size: .875rem; color: #7db6ff; white-space: nowrap; }
        .state[data-s="flying"], .state[data-s="retrying"] { color: #ffa51f; }
        .state[data-s="dead"], .state[data-s="dropped"] { color: #ff7357; }
        .empty { padding: 4px 22px 22px; color: #b6c2f0; font: 400 .9688rem/1.5 var(--fonte-texto); margin: 0; }
        @media (max-width: 560px) { li { grid-template-columns: 1fr auto; } .way { grid-column: 1 / -1; } code { grid-column: 1 / -1; } }
      </style>
      <section class="mail" aria-label="Correio da coruja">
        <header>${EYES}<h2>Correio da coruja</h2><a class="more" href="${links.central}">Ver todas</a></header>
        <ol aria-live="polite"></ol>
        <p class="empty" hidden></p>
      </section>`;
    this.follow();
  }

  async follow() {
    const list = this.shadowRoot.querySelector('ol');
    const empty = this.shadowRoot.querySelector('.empty');
    const limit = Number(this.getAttribute('limit') ?? 5);
    let source;
    try { source = await openSource(); } catch {
      empty.hidden = false;
      empty.textContent = 'A central está fora do ar. Este sistema continua funcionando sem ela.';
      return;
    }
    let last = '';
    const paint = () => {
      const mine = source.snapshot().messages.filter((message) => message.from === this.system || message.to.some((target) => target.name === this.system)).slice(-limit).reverse();
      const key = JSON.stringify(mine.map((message) => [message.id, message.to]));
      if (key === last) return;
      last = key;
      empty.hidden = mine.length > 0;
      empty.textContent = this.getAttribute('empty') ?? 'Nenhuma mensagem ainda.';
      list.replaceChildren(...mine.map((message) => this.row(message)));
    };
    source.subscribe(paint);
    paint();
  }

  row(message) {
    const sent = message.from === this.system;
    const { title, text } = describe(message);
    const targets = message.to.filter((target) => sent || target.name === this.system);
    const status = targets.map((target) => target.status).sort((a, b) => (a === 'done') - (b === 'done'))[0] ?? 'done';
    const others = sent ? message.to.map((target) => SYSTEM_NAME[target.name]).join(', ') || 'Central' : SYSTEM_NAME[message.from];
    const li = document.createElement('li');
    const key = `${message.id}${status}`;
    if (!this.seen.has(key) && this.seen.size) li.className = 'new';
    this.seen.add(key);
    li.innerHTML = '<span class="way"></span><span><strong></strong><span></span></span><span class="state"></span><code></code>';
    const [way, body, state, code] = li.children;
    way.textContent = `${sent ? 'para' : 'de'} ${others}`;
    body.firstChild.textContent = title;
    body.lastChild.textContent = text;
    state.textContent = statusName(status);
    state.dataset.s = status;
    code.textContent = message.type;
    return li;
  }
}

customElements.get('garage-bar') ?? customElements.define('garage-bar', GarageBar);
customElements.get('owl-mail') ?? customElements.define('owl-mail', OwlMail);
