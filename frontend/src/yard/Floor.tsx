import { BAY_DEPTH, bayOf, bayWidth, DEPTH, gateAt, LANE, yardLength, type Orientation } from './geometry';

/** Piso do pátio: vagas pintadas, rua, porta da Oficina e cancela. No celular os eixos trocam. */
export function Floor({ orientation, charging, gateOpen }: { orientation: Orientation; charging: boolean[]; gateOpen: boolean }) {
  const length = yardLength(orientation);
  const half = bayWidth(orientation) / 2 + 4;
  const portrait = orientation === 'portrait';
  const bays = charging.map((on, index) => ({ ...bayOf(index, orientation), on, index }));
  const side = (far: boolean, v: number) => (far ? DEPTH - v : v);
  const edges = bays.slice(0, 5).map(({ u }) => u);
  const lines = [edges[0] - half, ...edges.map((u) => u + half)];
  const [workshop, gate] = [edges[0] - half - 26, gateAt(orientation)];

  return (
    <svg className="floor" viewBox={portrait ? `0 0 ${DEPTH} ${length}` : `0 0 ${length} ${DEPTH}`} aria-hidden="true">
      <defs>
        <linearGradient id="floor-base" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#13207a" /><stop offset=".5" stopColor="#0d185f" /><stop offset="1" stopColor="#0a1250" /></linearGradient>
        <radialGradient id="pool"><stop offset="0" stopColor="#6f8dff" stopOpacity=".34" /><stop offset="1" stopColor="#6f8dff" stopOpacity="0" /></radialGradient>
        <radialGradient id="warm"><stop offset="0" stopColor="#ffa51f" stopOpacity=".72" /><stop offset="1" stopColor="#ffa51f" stopOpacity="0" /></radialGradient>
        <pattern id="hazard" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#05070f" /><rect width="8" height="16" fill="#ffa51f" /></pattern>
        <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" /><feColorMatrix values="0 0 0 0 .7  0 0 0 0 .78  0 0 0 0 1  0 0 0 .5 -.16" /></filter>
      </defs>
      <rect width="100%" height="100%" fill="url(#floor-base)" />
      <rect width="100%" height="100%" filter="url(#grain)" opacity=".16" />
      <g transform={portrait ? 'matrix(0 1 1 0 0 0)' : undefined}>
        {/* Luz dos postes */}
        {[0, 2, 4].map((i) => [90, DEPTH - 90].map((v) => <ellipse key={`${i}${v}`} cx={edges[i]} cy={v} rx="190" ry="150" fill="url(#pool)" />))}

        {/* Rua */}
        <rect x={workshop} y={BAY_DEPTH + 6} width={gate - workshop} height={DEPTH - 2 * BAY_DEPTH - 12} fill="#05070f" fillOpacity=".3" />
        <path d={`M${edges[0] - 20} ${LANE}H${gate - 40}`} stroke="#eceff6" strokeOpacity=".5" strokeWidth="3.5" strokeDasharray="30 26" fill="none" />
        {[1, 3].map((i) => <path key={i} d={`M${edges[i] + half - 26} ${LANE - 13}l24 13-24 13z`} fill="#eceff6" fillOpacity=".7" />)}

        {/* Vagas */}
        <g stroke="#eceff6" strokeOpacity=".72" strokeWidth="4" strokeLinecap="round">
          {[false, true].map((far) => lines.map((u) => <path key={`${far}${u}`} d={`M${u} ${side(far, 14)}V${side(far, BAY_DEPTH)}`} />))}
        </g>

        {/* Carregadores: um poste no fundo de cada vaga e o cabo até o carro */}
        {bays.map(({ u, far, on, index }) => (
          <g key={index} className={on ? 'charger charger--on' : 'charger'}>
            <path className="charger__cable" d={`M${u + 40} ${side(far, 20)}C${u + 40} ${side(far, 40)} ${u + 14} ${side(far, 22)} ${u + 4} ${side(far, 40)}`} fill="none" strokeWidth="4" strokeLinecap="round" />
            <rect x={u + 28} y={side(far, 14) - 9} width="24" height="18" rx="5" fill="#eceff6" />
            <circle className="charger__light" cx={u + 40} cy={side(far, 14)} r="4.4" />
          </g>
        ))}

        {/* Oficina, à esquerda da rua */}
        <rect x="-40" y="0" width={workshop + 40} height={DEPTH} fill="#05070f" />
        <ellipse cx={workshop} cy={LANE} rx="130" ry="96" fill="url(#warm)" />
        <rect x="-40" y={LANE - 66} width={workshop + 40} height="132" fill="#241503" />
        <rect x="-40" y={LANE - 66} width={workshop + 40} height="132" fill="url(#warm)" opacity=".9" />
        {[0.22, 0.6].map((k) => <path key={k} d={`M${workshop * k} ${LANE - 40}v80`} stroke="#ffd38f" strokeWidth="7" strokeLinecap="round" opacity=".85" />)}
        <rect x={workshop - 7} y="0" width="7" height={LANE - 66} fill="#39457a" />
        <rect x={workshop - 7} y={LANE + 66} width="7" height={LANE - 66} fill="#39457a" />
        <rect x={workshop - 2} y={LANE - 66} width="9" height="132" fill="url(#hazard)" />

        {/* Cancela e rua, à direita */}
        <rect x={gate} y="0" width={length - gate + 60} height={DEPTH} fill="#070d3a" />
        <rect x={gate} y={LANE - 66} width={length - gate + 60} height="132" fill="#05070f" fillOpacity=".62" />
        <path d={`M${gate} 0V${LANE - 66}M${gate} ${DEPTH}V${LANE + 66}`} stroke="#eceff6" strokeWidth="9" />
        <g className={gateOpen ? 'barrier barrier--open' : 'barrier'} style={{ transformOrigin: `${gate}px ${LANE - 78}px` }}>
          <path d={`M${gate} ${LANE - 78}V${LANE + 60}`} stroke="#f6f8fd" strokeWidth="9" strokeLinecap="round" />
          <path d={`M${gate} ${LANE - 56}V${LANE + 56}`} stroke="#e23a24" strokeWidth="9" strokeDasharray="15 17" />
        </g>
        <rect x={gate - 15} y={LANE - 95} width="30" height="30" rx="7" fill="#eceff6" />
        <circle cx={gate} cy={LANE - 80} r="5.5" className={gateOpen ? 'barrier__light barrier__light--open' : 'barrier__light'} />
      </g>
    </svg>
  );
}
