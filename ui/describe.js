/*
  Traduz as mensagens para quem não programa. Usado pelo painel da central e pelo correio de cada front.
*/
export const SYSTEM_NAME = { rental: 'Locadora', workshop: 'Oficina', store: 'Loja', meets: 'Encontros' };
export const CATEGORY_NAME = { compact: 'compacto', sedan: 'sedã', coupe: 'cupê', van: 'van', round: 'redondinho' };

// Uma e várias
const PART_NAME = {
  'BAT-MOD': ['módulo de bateria', 'módulos de bateria'], 'MOT-120': ['motor elétrico', 'motores elétricos'],
  'CHG-CBL': ['cabo de recarga', 'cabos de recarga'], 'LGT-LED': ['farol de LED', 'faróis de LED'],
  'BRK-PAD': ['jogo de pastilhas', 'jogos de pastilhas'], 'BRK-DSC': ['disco de freio', 'discos de freio'],
  'CLN-FLD': ['fluido de arrefecimento', 'fluidos de arrefecimento'], 'CAB-FLT': ['filtro de cabine', 'filtros de cabine'],
  'WHL-15': ['roda aro 15', 'rodas aro 15'], 'SUS-KIT': ['par de amortecedores', 'pares de amortecedores'],
  'STW-35': ['volante', 'volantes'], 'KEY-OWL': ['chaveiro da coruja', 'chaveiros da coruja'],
};
// Como a gente fala: a Kombi e a Brasília, o Fusca e o Opala.
const FEMININE = new Set(['Kombi', 'Brasilia']);
const SPELLING = { Brasilia: 'Brasília' };

const number = new Intl.NumberFormat('pt-BR');
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const km = (value) => `${number.format(value)} km`;
export const carName = (name) => SPELLING[name] ?? name;
export const theCar = (name) => `${FEMININE.has(name) ? 'a' : 'o'} ${carName(name)}`;
export const partName = (sku, quantity = 1) => PART_NAME[sku]?.[quantity === 1 ? 0 : 1] ?? sku;
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const parts = (items) => items.map(({ sku, quantity }) => `${quantity} ${partName(sku, quantity)}`).join(', ');
const date = (iso) => shortDate.format(new Date(`${iso}T12:00:00Z`)).replace('.', '');
const firstName = (name) => name.split(' ')[0];

const TEXT = {
  'rental.started': (d) => ['Chave entregue', `${firstName(d.driverName)} saiu com ${theCar(d.carName)}`],
  'rental.finished': (d) => ['Carro devolvido', `${capital(theCar(d.carName))} voltou com ${km(d.odometerKm)}`],
  'car.reserved': (d) => ['Carro reservado', `${capital(theCar(d.carName))} está separado para ${date(d.date)}`],
  'car.unavailable': (d) => ['Sem carro', `${d.reason}, ${date(d.date)}`],
  'maintenance.opened': (d) => ['Revisão aberta', `${capital(theCar(d.carName))} chegou a ${km(d.odometerKm)}`],
  'maintenance.finished': (d) => ['Revisão pronta', `Placa ${d.licensePlateId.replace('-', ' ')}, próxima aos ${km(d.nextAtKm)}`],
  'stock.reserved': (d) => ['Peças separadas', capital(parts(d.items))],
  'stock.rejected': (d) => ['Faltou peça', d.missing.map((item) => `${capital(partName(item.sku))}: pediram ${item.requested}, tem ${item.available}`).join('. ')],
  'stock.changed': (d) => ['Estoque mudou', d.items.map((item) => `${capital(partName(item.sku))}: ${item.available}`).join(', ')],
  'order.created': (d) => ['Pedido novo', capital(parts(d.items))],
  'order.cancelled': (d) => ['Pedido cancelado', d.reason === 'timeout' ? 'A Oficina não respondeu no prazo' : 'O cliente desistiu'],
  'registration.created': (d) => ['Inscrição nova', `${firstName(d.attendeeName)} em ${d.eventName}${d.needsCar ? `, quer ${d.preferredCategory ? `um carro ${CATEGORY_NAME[d.preferredCategory]}` : 'um carro'}` : ''}`],
  'registration.cancelled': () => ['Inscrição cancelada', 'A reserva do carro pode cair'],
};

/** Título e frase de uma mensagem. Uma mensagem que não segue o contrato vira "Mensagem ilegível". */
export function describe(message) {
  try {
    const [title, text] = TEXT[message.type](message.data);
    return { title, text };
  } catch {
    return { title: 'Mensagem ilegível', text: 'O conteúdo não segue o combinado entre os sistemas' };
  }
}

const STATUS = { flying: 'a caminho', retrying: 'tentando de novo', done: 'entregue', dead: 'na fila de erros', dropped: 'descartada' };
export const statusName = (status) => STATUS[status] ?? status;
