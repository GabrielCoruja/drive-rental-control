import type { DetailedHTMLProps, HTMLAttributes } from 'react';

// Componentes comuns da Garagem Coruja, carregados da central.
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'owl-mail': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { system: string; limit?: string; empty?: string };
    }
  }
}
