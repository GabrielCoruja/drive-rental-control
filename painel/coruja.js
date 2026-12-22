/*
  A coruja do meio. É a mesma do site do Gabriel, desenhada em 3D no navegador: ela olha para quem
  está falando, gira as engrenagens a cada recado e acende uma gaveta de memória.
  Sem placa de vídeo, com economia de dados ou com menos movimento, fica a foto.
*/
const SITE = new URL(globalThis.GARAGEM?.site ?? 'https://gabrielcoruja.github.io/', document.baseURI);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const LOOKS = { rental: [-1, 0.5], workshop: [-1, -0.55], store: [1, 0.5], meets: [1, -0.55] };
const near = (from, to, ms, speed) => from + (to - from) * (1 - Math.exp(-ms / speed));

const script = (path) => new Promise((resolve, reject) => {
  document.head.append(Object.assign(document.createElement('script'), { src: new URL(path, SITE).href, onload: resolve, onerror: reject }));
});

function strongEnough() {
  if (calm.matches || navigator.connection?.saveData) return false;
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
}

export async function openOwl(box) {
  const state = { look: [0, 0], goal: [0, 0], until: 0, spin: 0, turn: 0.1, light: 0, color: 'ambar', drawer: -1, drawers: new Array(8).fill(0), blink: 0, nextBlink: performance.now() + 2500 };
  let scene = null;
  let running = false;

  /** Um recado passou: olha para quem mandou, depois para quem vai receber. */
  const pass = (from, to, color = 'ambar') => {
    const now = performance.now();
    Object.assign(state, { spin: 1, light: 1, color, drawer: (state.drawer + 1) % 8, goal: LOOKS[to ?? from] ?? [0, 0], until: now + 1600 });
    state.drawers[state.drawer] = 1;
    wake();
  };
  const watch = (from) => { Object.assign(state, { goal: LOOKS[from] ?? [0, 0], until: performance.now() + 1600 }); wake(); };

  function draw(ms, now) {
    if (now > state.until) state.goal = [0, 0];
    state.look = state.look.map((value, i) => near(value, state.goal[i], ms, 110));
    state.spin = near(state.spin, 0, ms, 420);
    state.turn += state.spin * ms * 0.006;
    state.light = near(state.light, 0, ms, 380);
    if (now > state.nextBlink) { state.blink = 1; state.nextBlink = now + 3200 + Math.random() * 3800; }
    state.blink = Math.max(0, state.blink - ms / 190);
    const lid = Math.sin(state.blink * Math.PI);
    const [x, y] = state.look;
    scene.pose({ corpo: x * 0.06, cabeca: x * 0.42, tomba: -y * 0.1 });
    scene.rosto({ olhar: [x * 0.5, y * 0.5], pupila: 0.36 + state.light * 0.08, cima: lid * 0.62, baixo: lid * 0.4 });
    scene.girar(state.turn);
    scene.interior(0.15 + state.light * 0.85, state.color);
    state.drawers = state.drawers.map((open, i) => { scene.modulo(i, open, state.color); return near(open, 0, ms, 300); });
    scene.desenhar();
    return state.spin > 0.01 || state.blink > 0 || Math.hypot(...state.look.map((value, i) => value - state.goal[i])) > 0.004 || now < state.until;
  }

  function wake() {
    if (!scene || running) return;
    running = true;
    let last = performance.now();
    const step = (now) => {
      const busy = draw(Math.min(60, now - last), now);
      last = now;
      if (busy && scene) requestAnimationFrame(step); else running = false;
    };
    requestAnimationFrame(step);
  }

  async function build() {
    if (!strongEnough()) return;
    globalThis.Coruja ??= {};
    await script('assets/js/vendor/three.js');
    await script('assets/js/coruja3d.js');
    const canvas = Object.assign(document.createElement('canvas'), { className: 'owl__3d' });
    const rest = () => new Promise((resolve) => { setTimeout(resolve); });
    const ready = await globalThis.Coruja.criarCena3d(canvas, { fundo: false, descansar: rest });
    ready.pulsos([]);
    const frame = () => {
      const { width, height } = box.getBoundingClientRect();
      if (!width) return;
      ready.enquadrar({ largura: width, altura: height, caixa: { x: 0, y: 6, w: width, h: height - 12 }, densidade: Math.min(2, devicePixelRatio) });
      wake();
      if (!running) draw(16, performance.now());
    };
    box.append(canvas);
    scene = ready;
    new ResizeObserver(frame).observe(box);
    frame();
    box.dataset.live = '';
    canvas.addEventListener('webglcontextlost', () => { scene = null; canvas.remove(); delete box.dataset.live; });
    // Pisca de vez em quando, sem gastar bateria no resto do tempo.
    setInterval(() => { if (!document.hidden && performance.now() > state.nextBlink) wake(); }, 400);
  }

  build().catch((error) => console.warn('Sem a coruja em 3D, fica a foto.', error));
  return { pass, watch };
}
