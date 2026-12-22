/** Como a gente fala: a Kombi e a Brasília, o Fusca e o Opala. */
const FEMININE = new Set(['Kombi', 'Brasilia']);
const SPELLING: Record<string, string> = { Brasilia: 'Brasília' };

const number = new Intl.NumberFormat('pt-BR');
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayTime = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const km = (value: number) => `${number.format(value)} km`;
export const carName = (name: string) => SPELLING[name] ?? name;
export const article = (name: string) => (FEMININE.has(name) ? 'a' : 'o');
export const theCar = (name: string) => `${article(name)} ${carName(name)}`;
export const TheCar = (name: string) => `${article(name).toUpperCase()} ${carName(name)}`;
export const plate = (id: string) => id.replace('-', ' ');
export const firstName = (fullname: string) => fullname.split(' ')[0];
export const shortDate = (iso: string) => dayMonth.format(new Date(`${iso.slice(0, 10)}T12:00:00Z`)).replace('.', '').replace(' de ', ' ');
export const dateTime = (iso: string) => dayTime.format(new Date(iso)).replace('.', '').replace(' de ', ' ');

/** "há 2 dias", "há 5 h", "há 12 min", "agora" */
export function since(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return `há ${days} dias`;
}

const MESSAGES: Record<string, string> = {
  'Car or Driver already in use': 'Este carro ou este motorista já está em um aluguel.',
  'Car is in maintenance': 'O carro está em revisão na Oficina.',
  'Car is reserved for today': 'O carro está reservado para um encontro hoje.',
  'Car not found': 'Este carro não está mais na frota.',
  'Driver not found': 'Este motorista não está mais cadastrado.',
  'Driver has no car in use': 'Este motorista já devolveu o carro.',
  'email must be valid': 'Confira o e-mail: falta algo nele.',
  'Service Unavailable': 'A Locadora está desligada na central da coruja. Ligue por lá e tente de novo.',
};

/** Frase para quem usa o sistema, a partir da resposta da API. */
export const explain = (error: unknown) =>
  MESSAGES[(error as Error)?.message] ?? 'A Locadora não respondeu. Espere um pouco e tente de novo.';
