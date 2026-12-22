import type { Category } from '../types';

/*
  Carros vistos de cima, desenhados por medida. A frente aponta para o alto.
  Cada carroceria é um conjunto de proporções, sem copiar o desenho de um modelo real.
*/
interface Shape {
  length: number;
  front: number; // meia largura na frente, no meio e atrás
  middle: number;
  rear: number;
  noseRound: number;
  tailRound: number;
  cabin: [number, number]; // começo e fim dos vidros, a partir da frente
  roof: [number, number]; // começo e fim do teto
  taper: number; // quanto o teto fecha para trás
  axles: [number, number];
  track: number; // distância do centro até a roda
}

const SHAPES: Record<Category, Shape> = {
  compact: { length: 150, front: 33, middle: 35.5, rear: 34, noseRound: 26, tailRound: 16, cabin: [43, 142], roof: [66, 126], taper: 0.95, axles: [30, 119], track: 32 },
  sedan: { length: 168, front: 33, middle: 35.5, rear: 33.5, noseRound: 24, tailRound: 20, cabin: [53, 132], roof: [76, 114], taper: 0.94, axles: [32, 134], track: 32 },
  coupe: { length: 182, front: 34, middle: 37.5, rear: 35.5, noseRound: 22, tailRound: 20, cabin: [68, 154], roof: [92, 124], taper: 0.88, axles: [35, 146], track: 33.6 },
  van: { length: 166, front: 34.5, middle: 36, rear: 35.5, noseRound: 17, tailRound: 13, cabin: [7, 160], roof: [25, 151], taper: 1, axles: [36, 128], track: 32.4 },
  round: { length: 148, front: 33, middle: 36, rear: 34.5, noseRound: 47, tailRound: 50, cabin: [47, 117], roof: [68, 98], taper: 0.92, axles: [33, 116], track: 31.6 },
};

const PAINT: Record<string, [shade: string, base: string, light: string]> = {
  red: ['#6d1006', '#e23a24', '#ff927b'],
  gray: ['#5f6880', '#c3cbdc', '#ffffff'],
  blue: ['#0f2f86', '#3f7ff5', '#a9cbff'],
  green: ['#123d39', '#3d8a7e', '#a2d6ca'],
};
const paintOf = (color: string) => (color in PAINT ? color : 'gray');

/** Degradês usados por todos os carros. Fica uma vez na página. */
export function CarPaint() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        {Object.entries(PAINT).map(([name, [shade, base, light]]) => (
          <g key={name}>
            <linearGradient id={`paint-${name}`}>
              <stop offset="0" stopColor={shade} /><stop offset=".1" stopColor={base} /><stop offset=".25" stopColor={light} />
              <stop offset=".37" stopColor={base} /><stop offset=".86" stopColor={base} /><stop offset="1" stopColor={shade} />
            </linearGradient>
            <linearGradient id={`roof-${name}`} x1="0" x2="1" y1="0" y2=".5">
              <stop offset="0" stopColor={base} /><stop offset=".34" stopColor={light} /><stop offset=".62" stopColor={base} /><stop offset="1" stopColor={shade} />
            </linearGradient>
          </g>
        ))}
        <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#40549c" /><stop offset=".2" stopColor="#101838" /><stop offset="1" stopColor="#04060d" /></linearGradient>
        <linearGradient id="white-roof"><stop offset="0" stopColor="#aab3cb" /><stop offset=".3" stopColor="#ffffff" /><stop offset="1" stopColor="#c3cbdc" /></linearGradient>
        <linearGradient id="beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#f3f7ff" stopOpacity=".62" /><stop offset="1" stopColor="#f3f7ff" stopOpacity="0" /></linearGradient>
        <radialGradient id="ground-shadow"><stop offset=".55" stopColor="#01020a" stopOpacity=".7" /><stop offset="1" stopColor="#01020a" stopOpacity="0" /></radialGradient>
      </defs>
    </svg>
  );
}

const CX = 50;

/** Contorno fechado e simétrico, com larguras diferentes na frente, no meio e atrás. */
function hull(top: number, bottom: number, front: number, middle: number, rear: number, noseRound: number, tailRound: number) {
  const [a, b, half] = [top + noseRound, bottom - tailRound, (top + bottom) / 2];
  const right = (w: number) => CX + w;
  const left = (w: number) => CX - w;
  return `M${CX} ${top}C${right(front * 0.62)} ${top} ${right(front * 0.98)} ${top + noseRound * 0.3} ${right(front)} ${a}`
    + `C${right(front + 0.6)} ${a + (half - a) * 0.5} ${right(middle)} ${half - (half - a) * 0.4} ${right(middle)} ${half}`
    + `S${right(rear + 0.6)} ${b - (b - half) * 0.4} ${right(rear)} ${b}`
    + `C${right(rear * 0.98)} ${bottom - tailRound * 0.3} ${right(rear * 0.66)} ${bottom} ${CX} ${bottom}`
    + `C${left(rear * 0.66)} ${bottom} ${left(rear * 0.98)} ${bottom - tailRound * 0.3} ${left(rear)} ${b}`
    + `C${left(rear + 0.6)} ${b - (b - half) * 0.4} ${left(middle)} ${half + (b - half) * 0.4} ${left(middle)} ${half}`
    + `S${left(front + 0.6)} ${a + (half - a) * 0.5} ${left(front)} ${a}`
    + `C${left(front * 0.98)} ${top + noseRound * 0.3} ${left(front * 0.62)} ${top} ${CX} ${top}Z`;
}

function RoofDetail({ category, top, bottom, width }: { category: Category; top: number; bottom: number; width: number }) {
  const height = bottom - top;
  if (category === 'van') {
    // Painel solar: a van elétrica recarrega um pouco parada no sol.
    const [w, h] = [width * 1.36, (height - 28) / 4];
    return (
      <g>
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={CX - w / 2 + (i % 2) * (w / 2) + 0.8} y={top + 18 + Math.floor(i / 2) * h} width={w / 2 - 1.6} height={h - 1.6} rx="1.6" fill="#0d1a4d" stroke="#5470c9" strokeWidth=".5" />
        ))}
      </g>
    );
  }
  return (
    <g>
      <circle cx={CX} cy={bottom - 7} r="3" fill="#05070f" />
      <circle cx={CX} cy={bottom - 7} r="1.4" fill="#ffa51f" />
    </g>
  );
}

export function CarTop({ category, color }: { category: Category; color: string }) {
  const shape = SHAPES[category];
  const paint = paintOf(color);
  const top = 100 - shape.length / 2;
  const bottom = 100 + shape.length / 2;
  const { front, middle, rear } = shape;
  const [glassTop, glassBottom] = shape.cabin.map((y) => top + y);
  const [roofTop, roofBottom] = shape.roof.map((y) => top + y);
  const cabinWidth = middle - (category === 'van' ? 2.6 : 5.4);
  const roofWidth = cabinWidth - (category === 'van' ? 2.4 : 4.6);
  const body = hull(top, bottom, front, middle, rear, shape.noseRound, shape.tailRound);
  const lampY = top + (category === 'round' ? 15 : category === 'van' ? 6.4 : 8.6);
  const lampX = front * (category === 'round' ? 0.62 : 0.72);
  const tailX = rear * (category === 'round' ? 0.55 : 0.68);
  const tailY = bottom - (category === 'round' ? 8 : 4.6);

  return (
    <svg viewBox="0 0 100 200" className="car-art" aria-hidden="true">
      <path className="car-art__beam" fill="url(#beam)" d={`M${CX - lampX - 5} ${lampY}L${CX - 58} ${top - 150}H${CX + 58}L${CX + lampX + 5} ${lampY}Z`} />
      <ellipse cx={CX + 2} cy="104" rx={middle + 13} ry={shape.length / 2 + 12} fill="url(#ground-shadow)" />
      {shape.axles.map((y) => [-1, 1].map((side) => (
        <rect key={`${y}${side}`} x={CX + side * shape.track - 4.8} y={top + y - 11.5} width="9.6" height="23" rx="3.6" fill="#05070f" stroke="#39457a" strokeWidth=".6" />
      )))}
      {/* Para-choques */}
      <path d={hull(top - 2.4, bottom + 2.4, front - 3, middle - 8, rear - 3, shape.noseRound, shape.tailRound)} fill="#aeb7cf" />
      <path d={body} fill={`url(#paint-${paint})`} />
      {/* Vincos do capô e da tampa traseira */}
      {category !== 'van' && (
        <g fill="none" stroke="#05070f" strokeOpacity=".34" strokeWidth="1">
          <path d={`M${CX - cabinWidth * 0.94} ${glassTop + 1}Q${CX - front * 0.62} ${top + 22} ${CX - front * 0.34} ${top + 9}M${CX + cabinWidth * 0.94} ${glassTop + 1}Q${CX + front * 0.62} ${top + 22} ${CX + front * 0.34} ${top + 9}`} />
          {category !== 'compact' && <path d={`M${CX - rear * 0.76} ${glassBottom - 2}V${bottom - 12}Q${CX} ${bottom - 6} ${CX + rear * 0.76} ${bottom - 12}V${glassBottom - 2}`} />}
          <path stroke="#fff" strokeOpacity=".4" d={`M${CX} ${glassTop - 3}V${top + 8}`} />
        </g>
      )}
      {/* Faixas duplas dos cupês */}
      {category === 'coupe' && <path d={`M${CX - 5.4} ${top + 1}V${bottom - 1}M${CX + 5.4} ${top + 1}V${bottom - 1}`} stroke="#05070f" strokeWidth="6.4" strokeOpacity=".86" />}
      {/* Vidros, com o céu refletido no para-brisa */}
      <path d={hull(glassTop, glassBottom, cabinWidth * 0.94, cabinWidth, cabinWidth * shape.taper, category === 'round' ? 22 : 11, category === 'round' ? 26 : 13)} fill="url(#glass)" />
      <path d={`M${CX - cabinWidth * 0.7} ${roofTop - 2}L${CX - cabinWidth * 0.34} ${glassTop + 3}H${CX - cabinWidth * 0.02}L${CX - cabinWidth * 0.3} ${roofTop - 2}Z`} fill="#fff" fillOpacity=".2" />
      {/* Teto */}
      <path d={hull(roofTop, roofBottom, roofWidth * 0.965, roofWidth * 0.98, roofWidth * (0.5 + shape.taper / 2) * 0.97, 7, 7)} fill={category === 'van' ? 'url(#white-roof)' : `url(#roof-${paint})`} />
      {category === 'coupe' && <path d={`M${CX - 5.4} ${roofTop + 0.6}V${roofBottom - 0.6}M${CX + 5.4} ${roofTop + 0.6}V${roofBottom - 0.6}`} stroke="#05070f" strokeWidth="6.4" strokeOpacity=".86" />}
      <RoofDetail category={category} top={roofTop} bottom={roofBottom} width={roofWidth} />
      {/* Retrovisores */}
      {[-1, 1].map((side) => (
        <path key={side} d={`M${CX + side * (middle - 2)} ${glassTop + 11}l${side * 8} -2.4q${side * 2} 3.4 ${side * -0.6} 6.4l${side * -7} .8z`} fill={`url(#roof-${paint})`} stroke="#05070f" strokeOpacity=".3" strokeWidth=".5" />
      ))}
      {/* Faróis redondos com aro de luz e lanternas em barra */}
      <path d={`M${CX - lampX + 7} ${lampY - 1.6}Q${CX} ${lampY - 5.4} ${CX + lampX - 7} ${lampY - 1.6}`} stroke="#eef4ff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      {[-1, 1].map((side) => (
        <g key={side} className="car-art__lamp">
          <circle cx={CX + side * lampX} cy={lampY} r="4.3" fill="#0a1026" />
          <circle cx={CX + side * lampX} cy={lampY} r="3.1" fill="#f3f7ff" />
        </g>
      ))}
      <g stroke="#ff4326" strokeWidth="2.6" strokeLinecap="round" fill="none" className="car-art__tail">
        <path d={`M${CX - tailX - 4} ${tailY - 2.4}Q${CX - tailX} ${tailY - 0.4} ${CX - tailX + 9} ${tailY}M${CX + tailX + 4} ${tailY - 2.4}Q${CX + tailX} ${tailY - 0.4} ${CX + tailX - 9} ${tailY}`} />
      </g>
    </svg>
  );
}
