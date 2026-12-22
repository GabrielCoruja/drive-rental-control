import { cellsLeft } from '../lib/maintenance';
import type { Car, Category } from '../types';

/*
  Raio-x de lado: carroceria em traço de luz e, no assoalho, dez células.
  Cada célula acesa vale 1.000 km até a próxima revisão.
*/
interface Side { body: string; glass: string; front: number; rear: number }

const SIDES: Record<Category, Side> = {
  compact: {
    body: 'M24 88V70Q24 60 36 57L84 50L112 25Q117 20 126 20H224Q236 20 243 29L262 54Q270 58 270 68V88',
    glass: 'M96 50L118 28H160V50ZM168 28H222Q230 28 235 35L245 50H168Z', front: 68, rear: 226,
  },
  sedan: {
    body: 'M16 88V70Q16 60 28 57L86 51L114 25Q119 20 128 20H190Q200 20 207 27L230 50L286 53Q300 55 300 68V88',
    glass: 'M98 50L120 28H154V50ZM162 28H188Q195 28 200 33L217 50H162Z', front: 66, rear: 246,
  },
  coupe: {
    body: 'M10 88V71Q10 62 22 59L112 52L140 30Q146 25 156 25H190Q204 25 216 32L268 54L302 58Q310 60 310 70V88',
    glass: 'M124 51L146 33H174V51ZM182 33H192Q202 33 212 38L238 51H182Z', front: 64, rear: 252,
  },
  van: {
    body: 'M26 88V58Q26 48 32 40L46 18Q50 11 60 11H262Q274 11 276 22L282 62V88',
    glass: 'M42 44L56 21H92V44ZM100 21H140V44H100ZM148 21H188V44H148ZM196 21H236V44H196ZM244 21H262Q266 21 267 26L270 44H244Z', front: 72, rear: 234,
  },
  round: {
    body: 'M24 88Q22 66 44 60L78 54Q88 26 118 20Q160 13 194 24Q226 34 244 58Q272 62 274 88',
    glass: 'M90 52Q98 32 120 27Q136 24 148 24V52ZM156 24Q178 24 194 32Q210 40 219 52H156Z', front: 70, rear: 226,
  },
};

export function XRay({ car }: { car: Car }) {
  const { body, glass, front, rear } = SIDES[car.category];
  const cells = cellsLeft(car);
  const [start, width] = [front + 31, (rear - front - 62) / 10];
  const floor = `H${rear + 24}A24 24 0 0 0 ${rear - 24} 88H${front + 24}A24 24 0 0 0 ${front - 24} 88Z`;
  return (
    <svg viewBox="0 0 320 118" className={`xray ${cells <= 2 ? 'xray--low' : ''}`} aria-hidden="true">
      <path className="xray__glow" d={`${body}${floor}`} />
      <path className="xray__line" d={`${body}${floor}`} />
      <path className="xray__glass" d={glass} />
      {/* Motor sobre o eixo traseiro e inversor na frente */}
      <path className="xray__part" d={`M${start} 80H${front + 26}M${rear - 26} 80H${start + width * 10}`} />
      <rect className="xray__part" x={rear - 12} y="59" width="24" height="10" rx="4" />
      <rect className="xray__part" x={front - 12} y="59" width="24" height="10" rx="4" />
      {[front, rear].map((x) => (
        <g key={x} className="xray__wheel"><circle cx={x} cy="90" r="19" /><circle cx={x} cy="90" r="11" /><circle cx={x} cy="90" r="2.5" /></g>
      ))}
      {Array.from({ length: 10 }, (_, i) => (
        <rect key={i} className={i < cells ? 'xray__cell xray__cell--on' : 'xray__cell'} x={start + i * width + 1.2} y="73" width={width - 2.4} height="14" rx="1.8" />
      ))}
    </svg>
  );
}
