/*
  Os tubos entre a coruja e os sistemas, com as cápsulas que viajam dentro.
  Uma cápsula sai de um sistema, passa pela coruja e entra na fila de quem vai receber.
  Se quem recebe está desligado, ela para no tubo e a fila cresce à vista de todos.
*/
const NS = 'http://www.w3.org/2000/svg';
const SPEED = 1.05; // pixels por milissegundo
const GAP = 34; // espaço que cada cápsula ocupa na fila
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const el = (name, attributes, parent) => {
  const node = document.createElementNS(NS, name);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  parent?.append(node);
  return node;
};

export class Tubes {
  constructor(map, { onPass }) {
    this.map = map;
    this.svg = map.querySelector('.tubes');
    this.onPass = onPass; // chamado quando uma cápsula passa pela coruja
    this.lines = new Map();
    this.capsules = new Map();
    new ResizeObserver(() => this.draw()).observe(map);
    this.draw();
  }

  /** Desenha cada tubo a partir da posição real dos cartões na tela. */
  draw() {
    const area = this.map.getBoundingClientRect();
    const owl = this.map.querySelector('.owl').getBoundingClientRect();
    const place = (box) => ({ left: box.left - area.left, right: box.right - area.left, top: box.top - area.top, bottom: box.bottom - area.top, x: box.left - area.left + box.width / 2, y: box.top - area.top + box.height / 2 });
    const center = place(owl);
    const stacked = getComputedStyle(this.map).getPropertyValue('--stacked').trim() === '1';
    this.svg.setAttribute('viewBox', `0 0 ${area.width} ${area.height}`);

    this.map.querySelectorAll('.station').forEach((station) => {
      const name = station.dataset.system;
      const card = place(station.getBoundingClientRect());
      let d;
      if (stacked) {
        // No celular um tubo só desce pela margem, com uma saída para cada sistema.
        const trunk = card.left - 24;
        d = `M${center.x} ${center.bottom - 30}V${center.bottom + 2}Q${center.x} ${center.bottom + 18} ${center.x - 18} ${center.bottom + 18}H${trunk + 18}Q${trunk} ${center.bottom + 18} ${trunk} ${center.bottom + 36}V${card.y - 16}Q${trunk} ${card.y} ${trunk + 14} ${card.y}H${card.left + 2}`;
      } else {
        const onLeft = card.x < center.x;
        const edge = onLeft ? card.right : card.left;
        const side = onLeft ? 1 : -1;
        const port = center.y + (card.y < center.y ? -0.05 : 0.17) * (center.bottom - center.top);
        const mouth = center.x - side * (center.right - center.left) * 0.36;
        const middle = edge + (mouth - edge) * 0.5;
        d = `M${mouth} ${port}C${middle} ${port} ${middle} ${card.y} ${edge + side * 46} ${card.y}H${edge - side * 2}`;
      }
      let line = this.lines.get(name);
      if (!line) {
        const group = el('g', { class: 'tube', 'data-system': name }, this.svg);
        line = { group, paths: ['tube__edge', 'tube__glass', 'tube__shine'].map((className) => el('path', { class: className }, group)) };
        this.lines.set(name, line);
      }
      line.paths.forEach((path) => path.setAttribute('d', d));
      line.length = line.paths[0].getTotalLength();
    });
    this.layer ??= el('g', { class: 'capsules' });
    this.svg.append(this.layer); // sempre por cima dos tubos
    this.capsules.forEach((capsule) => this.put(capsule));
  }

  setPower(name, on) { this.lines.get(name)?.group.toggleAttribute('data-off', !on); }

  /**
   * Uma cápsula nova. Sem `from`, ela já aparece esperando na fila.
   * Sem `to`, ninguém lê este recado: ele chega na coruja e fica com ela.
   */
  add(id, { from, to }) {
    const node = el('g', { class: 'capsule' }, this.layer);
    el('rect', { x: -13, y: -8, width: 26, height: 16, rx: 8 }, node);
    el('circle', { cx: 0, cy: 0, r: 3.4 }, node);
    const capsule = { id, to, node, line: from ?? to, s: 0, waiting: !from, leaving: null };
    capsule.s = this.lines.get(capsule.line).length - (from ? 0 : 20);
    capsule.heading = from ? 'owl' : 'system';
    this.capsules.set(id, capsule);
    this.put(capsule);
    this.wake();
  }

  /** Mudou a situação da mensagem: ok entra no sistema, erro fica vermelha e dá um passo atrás, fim sai de cena. */
  settle(id, how, done) {
    const capsule = this.capsules.get(id);
    if (!capsule) return done?.();
    if (how === 'retry') {
      capsule.node.dataset.bad = '';
      capsule.bounce = 1;
    } else {
      if (how === 'dead') capsule.node.dataset.bad = '';
      capsule.leaving = { how, done };
    }
    this.wake();
  }

  has(id) { return this.capsules.has(id); }

  wake() {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const step = (now) => {
      const moved = this.advance(Math.min(50, now - last));
      last = now;
      if (moved) requestAnimationFrame(step); else this.running = false;
    };
    requestAnimationFrame(step);
  }

  advance(ms) {
    let moved = false;
    const line = new Map(); // quantas já esperam em cada tubo, da mais antiga à mais nova
    for (const capsule of [...this.capsules.values()]) {
      const { length } = this.lines.get(capsule.line);
      const stride = calm.matches ? Infinity : SPEED * ms;
      if (capsule.heading === 'owl') {
        moved = true;
        capsule.s = Math.max(0, capsule.s - stride);
        if (capsule.s === 0) {
          this.onPass(capsule.line, capsule.to);
          if (!capsule.to) { this.remove(capsule); continue; }
          capsule.heading = 'system';
          capsule.line = capsule.to;
        }
      } else if (capsule.leaving) {
        // Só sai depois de chegar: a resposta pode ser mais rápida que o desenho.
        moved = true;
        capsule.s += stride;
        if (capsule.s >= length) { this.remove(capsule); capsule.leaving.done?.(); continue; }
      } else {
        const ahead = line.get(capsule.line) ?? 0;
        line.set(capsule.line, ahead + 1);
        if (capsule.bounce > 0) capsule.bounce = Math.max(0, capsule.bounce - ms / 700);
        const goal = Math.max(18, length - 20 - ahead * GAP) - (capsule.bounce ?? 0) * 46;
        const next = capsule.s < goal ? Math.min(goal, capsule.s + stride) : Math.max(goal, capsule.s - stride);
        if (Math.abs(next - capsule.s) > 0.05 || capsule.bounce > 0) moved = true;
        capsule.s = next;
      }
      this.put(capsule);
    }
    return moved;
  }

  put({ node, line, s }) {
    const { paths: [path], length } = this.lines.get(line);
    const at = path.getPointAtLength(Math.min(length, s));
    const ahead = path.getPointAtLength(Math.min(length, s + 2));
    const behind = path.getPointAtLength(Math.max(0, s - 2));
    const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
    node.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) rotate(${angle.toFixed(1)})`);
  }

  remove(capsule) {
    capsule.node.remove();
    this.capsules.delete(capsule.id);
  }
}
