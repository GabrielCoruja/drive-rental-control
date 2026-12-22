/*
  Desenha as doze peças da garagem em SVG, usadas pela Loja e pela Oficina.
  Uma luz só, vinda do alto à esquerda, e os materiais da coruja: cerâmica, grafite, vidro e âmbar.
  Rodar com: node ferramentas/pecas.mjs
*/
import { writeFileSync } from 'node:fs';

const n = (value) => Number(value.toFixed(2));
const range = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
const polar = (cx, cy, r, degrees) => { const a = (degrees - 90) * Math.PI / 180; return [n(cx + r * Math.cos(a)), n(cy + r * Math.sin(a))]; };
const gradient = (id, stops, attrs = 'x1="0" y1="0" x2="1" y2="1"') => `<linearGradient id="${id}" ${attrs}>${stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient>`;
const across = 'x1="0" y1="0" x2="1" y2="0"';
const down = 'x1="0" y1="0" x2="0" y2="1"';

const MATERIALS = [
  gradient('ceramic', [[0, '#ffffff'], [.5, '#e6eaf4'], [1, '#a3adc8']]),
  gradient('ceramic-side', [[0, '#c3cbdf'], [1, '#8d98b8']], down),
  gradient('graphite', [[0, '#4a5583'], [.5, '#272f55'], [1, '#12182f']]),
  gradient('steel', [[0, '#8e99bb'], [.18, '#f4f6fc'], [.42, '#aab4cf'], [.7, '#6d789c'], [1, '#c4ccdf']], across),
  gradient('steel-down', [[0, '#f4f6fc'], [.4, '#b3bcd5'], [1, '#66719a']], down),
  gradient('amber', [[0, '#ffd08a'], [.45, '#ffa51f'], [1, '#c56c00']]),
  gradient('amber-across', [[0, '#b86200'], [.3, '#ffc56b'], [.6, '#ffa51f'], [1, '#9c5200']], across),
  gradient('red', [[0, '#ff8a72'], [.5, '#e8402a'], [1, '#8f1a0b']]),
  gradient('blue', [[0, '#a9cbff'], [.5, '#3f7ff5'], [1, '#12327e']]),
  gradient('glass', [[0, '#33427c'], [.35, '#0b1024'], [1, '#04060d']]),
  '<radialGradient id="shadow"><stop offset="0" stop-color="#0a0f28" stop-opacity=".42"/><stop offset="1" stop-color="#0a0f28" stop-opacity="0"/></radialGradient>',
];

const part = (sku, title, body, shadow = [120, 216, 82, 13]) => {
  const used = MATERIALS.filter((item) => body.includes(`url(#${/id="([^"]+)"/.exec(item)[1]})`) || item.includes('id="shadow"'));
  // Ids com o código da peça: vários desenhos podem viver na mesma página
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img"><title>${title}</title><defs>${used.join('')}</defs><ellipse cx="${shadow[0]}" cy="${shadow[1]}" rx="${shadow[2]}" ry="${shadow[3]}" fill="url(#shadow)"/>${body}</svg>`
    .replace(/id="([a-z-]+)"/g, `id="${sku}-$1"`).replace(/url\(#([a-z-]+)\)/g, `url(#${sku}-$1)`);
  writeFileSync(new URL(`../pecas/${sku}.svg`, import.meta.url), `${svg}\n`);
};

// Caixa em perspectiva: tampa, frente e lado
const iso = (x, y, z) => [n(120 + (x - y) * .866), n(150 + (x + y) * .5 - z)];
const face = (points, fill, extra = '') => `<path d="M${points.map((p) => p.join(' ')).join('L')}Z" fill="${fill}" ${extra}/>`;

// ---------- Módulo de bateria ----------
{
  const [w, d, h] = [94, 74, 62];
  const at = (x, y, z) => iso(x - w / 2, y - d / 2, z);
  const cell = (i, j) => {
    const [cx, cy] = at(13 + i * 22.6, 19 + j * 36, h);
    return `<ellipse cx="${cx}" cy="${cy - 5}" rx="13" ry="7.6" fill="#12182f"/><path d="M${cx - 13} ${cy - 8}v3a13 7.6 0 0 0 26 0v-3" fill="url(#steel)"/><ellipse cx="${cx}" cy="${cy - 8}" rx="13" ry="7.6" fill="url(#steel-down)"/><ellipse cx="${cx}" cy="${cy - 9}" rx="5.4" ry="3.1" fill="url(#amber)"/>`;
  };
  const window = [at(12, d, 48), at(w - 12, d, 48), at(w - 12, d, 20), at(12, d, 20)];
  part('BAT-MOD', 'Módulo de bateria', [
    face([at(0, 0, h), at(w, 0, h), at(w, d, h), at(0, d, h)], 'url(#ceramic)'),
    face([at(0, d, h), at(w, d, h), at(w, d, 0), at(0, d, 0)], 'url(#ceramic)'),
    face([at(w, 0, h), at(w, d, h), at(w, d, 0), at(w, 0, 0)], 'url(#ceramic-side)'),
    range(2, (j) => range(4, (i) => cell(i, j))),
    `<path d="M${at(13, 19, h + 9).join(' ')}L${at(81, 19, h + 9).join(' ')}M${at(13, 55, h + 9).join(' ')}L${at(81, 55, h + 9).join(' ')}" stroke="#ffa51f" stroke-width="3.4" stroke-linecap="round"/>`,
    face(window, '#05070f'),
    range(7, (i) => { const a = 17 + i * 9; return face([at(a, d, 43), at(a + 6, d, 43), at(a + 6, d, 25), at(a, d, 25)], i < 6 ? '#ffa51f' : '#2a3152'); }),
    range(4, (i) => face([at(w, 14 + i * 13, 48), at(w, 20 + i * 13, 48), at(w, 20 + i * 13, 16), at(w, 14 + i * 13, 16)], '#6d789c')),
  ].join(''), [122, 206, 92, 16]);
}

// ---------- Motor elétrico ----------
part('MOT-120', 'Motor elétrico', [
  '<rect x="188" y="106" width="34" height="22" rx="4" fill="url(#steel-down)"/><rect x="214" y="110" width="8" height="14" fill="#66719a"/>',
  '<path d="M62 48H176a16 69 0 0 1 0 138H62Z" fill="url(#steel-down)"/>',
  range(9, (i) => `<path d="M${76 + i * 12} 48a16 69 0 0 1 0 138" fill="none" stroke="#39457a" stroke-width="4.5"/><path d="M${79.4 + i * 12} 48a16 69 0 0 1 0 138" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/>`),
  '<path d="M176 48a16 69 0 0 1 0 138h6a16 69 0 0 0 0-138Z" fill="url(#amber)"/>',
  '<rect x="86" y="24" width="66" height="30" rx="8" fill="url(#graphite)"/><rect x="95" y="31" width="48" height="15" rx="4" fill="#05070f"/>',
  range(5, (i) => `<circle cx="${103 + i * 8}" cy="38.5" r="2.4" fill="#ffa51f"/>`),
  '<path d="M76 184h22l6 22H70ZM150 184h22l6 22h-34Z" fill="url(#graphite)"/>',
  '<ellipse cx="62" cy="117" rx="26" ry="69" fill="url(#ceramic)"/><ellipse cx="59" cy="117" rx="18" ry="49" fill="url(#graphite)"/>',
  range(6, (i) => { const [x, y] = polar(0, 0, 1, i * 60 + 30); return `<circle cx="${n(61 + x * 21.5)}" cy="${n(117 + y * 58)}" r="3.4" fill="#66719a"/>`; }),
  '<ellipse cx="57" cy="117" rx="8" ry="22" fill="url(#amber)"/><ellipse cx="55" cy="117" rx="4" ry="12" fill="#05070f"/>',
].join(''), [128, 210, 92, 12]);

// ---------- Cabo de recarga ----------
part('CHG-CBL', 'Cabo de recarga', [
  range(3, (i) => { const y = 150 + i * 13; const path = `M44 ${y}a76 30 0 0 0 152 0a76 30 0 0 0 -152 0Z`; return `<path d="${path}" fill="none" stroke="#0a0f28" stroke-width="15"/><path d="${path}" fill="none" stroke="#2a3152" stroke-width="11"/><path d="M48 ${y - 6}a73 28 0 0 1 144 0" fill="none" stroke="#6d7db8" stroke-width="2.4" stroke-linecap="round"/>`; }).split('</path>').join(''),
  '<path d="M190 146C206 108 176 96 146 108" fill="none" stroke="#0a0f28" stroke-width="15" stroke-linecap="round"/><path d="M190 146C206 108 176 96 146 108" fill="none" stroke="#2a3152" stroke-width="11" stroke-linecap="round"/>',
  '<path d="M150 116L110 128Q96 131 90 119L78 92 122 70 150 92Q158 104 150 116Z" fill="url(#ceramic)"/>',
  '<path d="M112 121l30-9q8-3 5-11l-4-6-38 15Z" fill="url(#ceramic-side)"/>',
  '<circle cx="86" cy="66" r="43" fill="url(#ceramic)"/><circle cx="86" cy="66" r="36" fill="#ffa51f"/><circle cx="86" cy="66" r="32.5" fill="url(#glass)"/>',
  [[0, 0, 5.2], [-15, 0, 5.2], [15, 0, 5.2], [-9, 14, 5.2], [9, 14, 5.2], [-9, -14, 3.4], [9, -14, 3.4]].map(([x, y, r]) => `<circle cx="${86 + x}" cy="${66 + y}" r="${r + 2}" fill="#39457a"/><circle cx="${86 + x}" cy="${66 + y}" r="${r}" fill="#020308"/>`).join(''),
].join(''), [120, 208, 90, 13]);

// ---------- Farol de LED: o olho da coruja ----------
part('LGT-LED', 'Farol redondo de LED', [
  '<circle cx="120" cy="118" r="92" fill="url(#steel-down)"/><circle cx="120" cy="118" r="83" fill="url(#graphite)"/><circle cx="120" cy="118" r="76" fill="url(#glass)"/>',
  range(7, (ring) => { const r = 16 + ring * 8.6; const count = Math.round(r * .74); return range(count, (i) => { const [x, y] = polar(120, 118, r, (i / count) * 360 + ring * 7); return `<circle cx="${x}" cy="${y}" r="${n(2.1 + ring * .18)}" fill="${ring === 6 ? '#fff' : '#ffd691'}" fill-opacity="${n(.98 - ring * .07 + (ring === 6 ? .4 : 0))}"/>`; }); }),
  '<circle cx="120" cy="118" r="9" fill="#fff"/>',
  '<path d="M62 82a68 68 0 0 1 58-32a68 68 0 0 1 20 3C104 58 80 76 66 106Z" fill="#fff" fill-opacity=".2"/>',
  range(3, (i) => { const [x, y] = polar(120, 118, 87.5, i * 120 + 60); return `<circle cx="${x}" cy="${y}" r="4" fill="#4d5a8c"/><path d="M${x - 2.6} ${y}h5.2" stroke="#eef1fa" stroke-width="1.4"/>`; }),
].join(''), [120, 218, 78, 11]);

// ---------- Pastilhas de freio ----------
{
  const pad = (dx, dy, face) => {
    const cy = 262 + dy; const cx = 120 + dx;
    const arc = (r0, r1, a) => { const [x1, y1] = polar(cx, cy, r1, -a); const [x2, y2] = polar(cx, cy, r1, a); const [x3, y3] = polar(cx, cy, r0, a); const [x4, y4] = polar(cx, cy, r0, -a); return `M${x1} ${y1}A${r1} ${r1} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r0} ${r0} 0 0 0 ${x4} ${y4}Z`; };
    const [ex, ey] = polar(cx, cy, 148, -33); const [fx, fy] = polar(cx, cy, 148, 33);
    return `<path d="${arc(122, 180, 29)}" fill="url(#steel-down)" stroke="url(#steel-down)" stroke-width="9" stroke-linejoin="round"/><circle cx="${ex}" cy="${ey}" r="10" fill="url(#steel-down)"/><circle cx="${fx}" cy="${fy}" r="10" fill="url(#steel-down)"/><circle cx="${ex}" cy="${ey}" r="4" fill="#12182f"/><circle cx="${fx}" cy="${fy}" r="4" fill="#12182f"/>${face ? `<path d="${arc(128, 174, 25)}" fill="url(#graphite)" stroke="#12182f" stroke-width="6" stroke-linejoin="round"/><path d="M${cx} ${cy - 178}V${cy - 124}" stroke="#ffa51f" stroke-width="5"/>${range(26, (i) => { const [x, y] = polar(cx, cy, 131 + ((i * 17) % 41), -23 + ((i * 11) % 47)); return `<circle cx="${x}" cy="${y}" r="1.5" fill="#8e99bb" fill-opacity=".8"/>`; })}` : ''}`;
  };
  part('BRK-PAD', 'Pastilhas de freio', `${pad(10, -36, false)}${pad(-6, 28, true)}`, [118, 198, 92, 13]);
}

// ---------- Disco de freio ----------
part('BRK-DSC', 'Disco de freio ventilado', [
  '<circle cx="124" cy="122" r="93" fill="#39457a"/><circle cx="118" cy="118" r="93" fill="url(#steel-down)"/><circle cx="118" cy="118" r="93" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6"/>',
  range(3, (ring) => range(18, (i) => { const [x, y] = polar(118, 118, 56 + ring * 14, i * 20 + ring * 9); return `<circle cx="${x}" cy="${y}" r="3.7" fill="#1b2348"/><path d="M${n(x - 2.6)} ${n(y + 2.6)}a3.7 3.7 0 0 0 6.2-3" stroke="#fff" stroke-opacity=".7" fill="none"/>`; })),
  range(6, (i) => { const [a, b] = polar(118, 118, 48, i * 60 + 4); const [c, d] = polar(118, 118, 89, i * 60 + 24); return `<path d="M${a} ${b}L${c} ${d}" stroke="#66719a" stroke-width="3.4" stroke-linecap="round"/>`; }),
  '<circle cx="118" cy="118" r="43" fill="url(#graphite)"/><circle cx="118" cy="118" r="36" fill="url(#ceramic)"/><circle cx="118" cy="118" r="15" fill="#12182f"/>',
  range(5, (i) => { const [x, y] = polar(118, 118, 25, i * 72); return `<circle cx="${x}" cy="${y}" r="4.6" fill="#39457a"/>`; }),
  '<path d="M196 66q22 10 26 46t-14 62q-6 9-16 4l-14-9q-8-5-5-14 8-20 3-46-2-12 5-18Z" fill="url(#red)"/><path d="M200 84q10 12 11 32t-7 38" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/><circle cx="196" cy="98" r="5" fill="#7d1408"/><circle cx="193" cy="140" r="5" fill="#7d1408"/>',
].join(''), [122, 220, 80, 11]);

// ---------- Fluido de arrefecimento ----------
part('CLN-FLD', 'Fluido de arrefecimento', [
  '<rect x="98" y="16" width="46" height="26" rx="6" fill="url(#amber-across)"/>', range(6, (i) => `<path d="M${103 + i * 7.4} 18v22" stroke="#8a4a00" stroke-opacity=".5" stroke-width="2"/>`),
  '<path d="M102 42h38v12q0 8 14 17 20 13 20 36v88q0 17-17 17H83q-17 0-17-17v-88q0-23 20-36 16-10 16-17Z" fill="url(#ceramic)"/>',
  '<path d="M150 72q18 14 18 36v88q0 12-12 14" fill="none" stroke="#8d98b8" stroke-width="8" stroke-linecap="round" stroke-opacity=".6"/>',
  '<rect x="80" y="104" width="68" height="84" rx="12" fill="url(#glass)"/>',
  range(6, (row) => range(5, (col) => `<circle cx="${92 + col * 11}" cy="${119 + row * 11}" r="3.4" fill="${row > 1 || (row === 1 && col % 2) ? '#7db6ff' : '#2a3152'}"/>`)),
  '<path d="M82 84q-8 8-8 24v60" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-opacity=".9"/>',
].join(''), [120, 214, 66, 11]);

// ---------- Filtro de cabine ----------
{
  const [w, d, h] = [116, 92, 26];
  const at = (x, y, z) => iso(x - w / 2, y - d / 2, z - 18);
  part('CAB-FLT', 'Filtro de cabine', [
    face([at(0, d, h), at(w, d, h), at(w, d, 0), at(0, d, 0)], 'url(#ceramic)'),
    face([at(w, 0, h), at(w, d, h), at(w, d, 0), at(w, 0, 0)], 'url(#ceramic-side)'),
    face([at(0, 0, h), at(w, 0, h), at(w, d, h), at(0, d, h)], 'url(#ceramic)'),
    face([at(9, 9, h), at(w - 9, 9, h), at(w - 9, d - 9, h), at(9, d - 9, h)], '#12182f'),
    range(12, (i) => { const x = 11 + i * 8; return face([at(x, 10, h - 5), at(x + 4, 10, h + 3), at(x + 4, d - 10, h + 3), at(x, d - 10, h - 5)], '#6f8dd8') + face([at(x + 4, 10, h + 3), at(x + 8, 10, h - 5), at(x + 8, d - 10, h - 5), at(x + 4, d - 10, h + 3)], '#2b3f86'); }),
    `<path d="M${at(30, d, 13).join(' ')}L${at(78, d, 13).join(' ')}" stroke="#ffa51f" stroke-width="5" stroke-linecap="round"/><path d="M${at(78, d, 13).join(' ')}l-9 -11M${at(78, d, 13).join(' ')}l-12 0" stroke="#ffa51f" stroke-width="5" stroke-linecap="round"/>`,
  ].join(''), [120, 206, 98, 16]);
}

// ---------- Roda ----------
part('WHL-15', 'Roda de liga aro 15', [
  '<circle cx="120" cy="118" r="98" fill="#0a0f28"/><circle cx="120" cy="118" r="97" fill="none" stroke="#39457a" stroke-width="2.4" stroke-dasharray="7 5"/><circle cx="120" cy="118" r="80" fill="none" stroke="#2a3152" stroke-width="3"/>',
  '<circle cx="120" cy="118" r="70" fill="url(#steel-down)"/><circle cx="120" cy="118" r="63" fill="#05070f"/><circle cx="120" cy="118" r="44" fill="#1b2348"/>',
  range(5, (i) => { const p = (r, a) => polar(120, 118, r, i * 72 + a).join(' '); return `<path d="M${p(13, -58)}L${p(66, -13)}A66 66 0 0 1 ${p(66, 13)}L${p(13, 58)}Z" fill="url(#steel-down)"/><path d="M${p(20, -14)}L${p(60, -6)}L${p(60, 6)}L${p(20, 14)}Z" fill="#66719a" fill-opacity=".55"/><path d="M${p(16, -46)}L${p(65, -12)}" stroke="#fff" stroke-opacity=".85" stroke-width="1.6"/>`; }),
  '<circle cx="120" cy="118" r="19" fill="url(#ceramic)"/><circle cx="120" cy="118" r="11" fill="url(#amber)"/><circle cx="120" cy="118" r="4.6" fill="#05070f"/>',
  '<path d="M48 76a84 84 0 0 1 56-42" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="5" stroke-linecap="round"/>',
].join(''), [120, 220, 74, 10]);

// ---------- Amortecedores ----------
{
  const strut = (x) => [
    `<circle cx="${x}" cy="26" r="13" fill="url(#steel-down)"/><circle cx="${x}" cy="26" r="5.4" fill="#12182f"/><rect x="${x - 21}" y="40" width="42" height="11" rx="5" fill="url(#ceramic)"/>`,
    `<rect x="${x - 6}" y="50" width="12" height="70" fill="url(#steel)"/><rect x="${x - 15}" y="112" width="30" height="82" rx="6" fill="url(#steel)"/>`,
    range(7, (i) => `<path d="M${x + 24} ${58 + i * 14}Q${x} ${74 + i * 14} ${x - 24} ${65 + i * 14}" fill="none" stroke="#8a4a00" stroke-width="10" stroke-linecap="round"/><path d="M${x + 24} ${57 + i * 14}Q${x} ${73 + i * 14} ${x - 24} ${64 + i * 14}" fill="none" stroke="#ffa51f" stroke-width="7.4" stroke-linecap="round"/><path d="M${x + 12} ${61.4 + i * 14}Q${x} ${69 + i * 14} ${x - 16} ${65 + i * 14}" fill="none" stroke="#ffe0b0" stroke-width="2" stroke-linecap="round"/>`),
    `<rect x="${x - 23}" y="156" width="46" height="12" rx="5" fill="url(#graphite)"/><circle cx="${x}" cy="203" r="12" fill="url(#steel-down)"/><circle cx="${x}" cy="203" r="5" fill="#12182f"/>`,
  ].join('');
  part('SUS-KIT', 'Par de amortecedores', `<g transform="rotate(-9 120 120)">${strut(84)}</g><g transform="rotate(9 120 120)">${strut(156)}</g>`, [120, 220, 78, 10]);
}

// ---------- Volante ----------
part('STW-35', 'Volante de três raios', [
  '<circle cx="120" cy="120" r="84" fill="none" stroke="#05070f" stroke-width="23"/><circle cx="120" cy="118" r="84" fill="none" stroke="url(#graphite)" stroke-width="19"/><path d="M48 74a84 84 0 0 1 72-40" fill="none" stroke="#8f9dd4" stroke-width="3.4" stroke-linecap="round"/>',
  range(48, (i) => { const [a, b] = polar(120, 118, 78, i * 7.5); const [c, d] = polar(120, 118, 74, i * 7.5 + 2.6); return `<path d="M${a} ${b}L${c} ${d}" stroke="#ffa51f" stroke-width="1.8" stroke-linecap="round"/>`; }),
  [90, 180, 270].map((a) => { const p = (r, o) => polar(120, 118, r, a + o).join(' '); return `<path d="M${p(24, -34)}L${p(75, -10)}L${p(75, 10)}L${p(24, 34)}Z" fill="url(#steel-down)"/>${range(3, (i) => { const [x, y] = polar(120, 118, 38 + i * 13, a); return `<circle cx="${x}" cy="${y}" r="${5 - i * .7}" fill="#12182f"/>`; })}`; }).join(''),
  '<circle cx="120" cy="118" r="31" fill="url(#ceramic)"/><circle cx="120" cy="118" r="24" fill="#05070f"/><circle cx="110.5" cy="116" r="8" fill="#ffa51f"/><circle cx="129.5" cy="116" r="8" fill="#ffa51f"/><circle cx="110.5" cy="116" r="3.2" fill="#05070f"/><circle cx="129.5" cy="116" r="3.2" fill="#05070f"/><path d="M120 116l4 4.5-4 7-4-7Z" fill="#ff5c1a"/>',
].join(''), [120, 219, 74, 10]);

// ---------- Chaveiro ----------
part('KEY-OWL', 'Chaveiro da coruja', [
  '<circle cx="164" cy="48" r="30" fill="none" stroke="#66719a" stroke-width="8"/><circle cx="163" cy="47" r="30" fill="none" stroke="url(#steel)" stroke-width="6"/>',
  range(3, (i) => `<ellipse cx="${n(141 - i * 9)}" cy="${n(75 + i * 10)}" rx="7" ry="9" transform="rotate(${42} ${n(141 - i * 9)} ${n(75 + i * 10)})" fill="none" stroke="url(#steel)" stroke-width="4"/>`),
  '<g transform="translate(22 88) scale(2.62)"><path d="M5 3C14 11 23 13 32 13S50 11 59 3C62 12 62 31 57 40Q55 43 51 43H13Q9 43 7 40C2 31 2 12 5 3Z" transform="translate(1.4 1.6)" fill="#8d98b8"/><path d="M5 3C14 11 23 13 32 13S50 11 59 3C62 12 62 31 57 40Q55 43 51 43H13Q9 43 7 40C2 31 2 12 5 3Z" fill="url(#ceramic)"/><path fill="#05070f" d="M19 13.5A13 13 0 0 1 32 21 13 13 0 0 1 45 13.5 13 13 0 0 1 41 38.5Q32 37 23 38.5A13 13 0 0 1 19 13.5Z"/><circle cx="19.5" cy="26" r="8.4" fill="url(#amber)"/><circle cx="44.5" cy="26" r="8.4" fill="url(#amber)"/><circle cx="19.5" cy="26" r="3.4" fill="#05070f"/><circle cx="44.5" cy="26" r="3.4" fill="#05070f"/><circle cx="17.6" cy="23.6" r="1.3" fill="#fff"/><circle cx="42.6" cy="23.6" r="1.3" fill="#fff"/><path fill="#ff5c1a" d="M32 25l4 4.5-4 7.5-4-7.5z"/></g>',
].join(''), [110, 214, 74, 11]);
