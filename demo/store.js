/*
  Loja simulada. Mesmas rotas, regras e mensagens de garagem-loja/backend.
*/
import { Refusal, newId } from './broker.js';

const DEADLINE_MS = 10 * 60_000; // sem resposta da Oficina neste prazo, o pedido é cancelado
const SHIPPING_FEE = 1_990;
const FREE_SHIPPING_FROM = 19_900;

const PRODUCTS = [
  ['BAT-MOD', 'Módulo de bateria 5 kWh', 'Células de ferro e fosfato com gestão própria. Quatro módulos dão cerca de 130 km a um compacto.', 489_000, 'eletrica', 4.9, 4],
  ['MOT-120', 'Motor elétrico 120 cv', 'Motor síncrono com inversor integrado, 230 Nm desde a largada. Encaixa no câmbio original.', 1_290_000, 'eletrica', 4.8, 1],
  ['CHG-CBL', 'Cabo de recarga 5 m', 'Tipo 2, 7,4 kW, com trava e capa de borracha para chuva.', 89_900, 'eletrica', 4.7, 9],
  ['LGT-LED', 'Farol redondo de LED', 'Sete polegadas, luz de 6.000 K e aro de posição. Par com chicote pronto.', 64_900, 'acessorios', 4.8, 5],
  ['BRK-PAD', 'Jogo de pastilhas', 'Freio dianteiro em composto de cerâmica: pouco pó e silêncio na frenagem.', 21_990, 'freios', 4.6, 6],
  ['BRK-DSC', 'Disco de freio ventilado', 'Furado e ranhurado, 280 mm. Vendido por unidade.', 38_900, 'freios', 4.7, 5],
  ['CLN-FLD', 'Fluido de arrefecimento 1 L', 'Baixa condutividade, próprio para bateria e inversor.', 5_990, 'revisao', 4.5, 14],
  ['CAB-FLT', 'Filtro de cabine', 'Carvão ativado contra pó, pólen e cheiro de estrada.', 4_590, 'revisao', 4.4, 3],
  ['WHL-15', 'Roda de liga aro 15', 'Cinco raios, 6,5 polegadas de tala, acabamento diamantado.', 74_900, 'rodagem', 4.7, 8],
  ['SUS-KIT', 'Par de amortecedores', 'Regulagem de altura e de carga, com mola progressiva.', 189_900, 'rodagem', 4.8, 2],
  ['STW-35', 'Volante de três raios', 'Aro de 35 cm em couro perfurado, raios escovados.', 45_900, 'acessorios', 4.9, 3],
  ['KEY-OWL', 'Chaveiro da coruja', 'Cerâmica com olho âmbar. Brilha no escuro.', 2_990, 'acessorios', 5, 40],
];

const COUPONS = {
  CORUJA10: { type: 'percent', value: 10, minSubtotal: 0 },
  BEMVINDO20: { type: 'fixed', value: 2_000, minSubtotal: 10_000 },
  FRETEGRATIS: { type: 'free-shipping', value: 0, minSubtotal: 0 },
};

function totals(subtotal, code) {
  const found = COUPONS[code];
  const coupon = found && subtotal >= found.minSubtotal ? found : null;
  let discount = 0;
  if (coupon?.type === 'percent') discount = Math.round((subtotal * coupon.value) / 100);
  if (coupon?.type === 'fixed') discount = Math.min(coupon.value, subtotal);
  const shipping = subtotal >= FREE_SHIPPING_FROM || coupon?.type === 'free-shipping' ? 0 : SHIPPING_FEE;
  return { subtotalCents: subtotal, discountCents: discount, shippingCents: shipping, totalCents: subtotal - discount + shipping };
}

const REQUIRED = ['name', 'email', 'cep', 'address', 'city', 'payment'];

function createOrder({ own, now, publish }, { body, headers }) {
  // A mesma chave devolve o mesmo pedido. Com outro conteúdo, é erro de quem chamou.
  const key = headers['idempotency-key'];
  const request = JSON.stringify(body);
  const repeated = key && own.orders.find((order) => order.idempotencyKey === key);
  if (repeated && repeated.request !== request) throw new Refusal(409, 'Esta chave já foi usada em outro pedido');
  if (repeated) return [202, view(repeated)];

  const items = Array.isArray(body?.items) ? body.items : [];
  if (!items.length) throw new Refusal(400, 'O carrinho está vazio');
  const absent = REQUIRED.filter((field) => !String(body.customer?.[field] ?? '').trim());
  if (absent.length) throw new Refusal(400, `Faltam dados da entrega: ${absent.join(', ')}`);

  // O preço vem do catálogo do servidor. O que o navegador mandar é ignorado.
  const lines = items.map(({ sku, quantity }) => {
    const product = own.products.find((item) => item.sku === sku);
    if (!product) throw new Refusal(400, `Produto desconhecido: ${sku}`);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new Refusal(400, 'Quantidade inválida');
    return { sku, name: product.name, quantity, unitPriceCents: product.priceCents };
  });
  const couponCode = body.couponCode ? String(body.couponCode).trim().toUpperCase() : null;
  if (couponCode && !COUPONS[couponCode]) throw new Refusal(400, 'Cupom inválido');

  const id = newId();
  const order = {
    id,
    code: `GC-${id.slice(0, 5).toUpperCase()}`,
    idempotencyKey: key ?? null,
    request,
    status: 'PENDING',
    cancelReason: null,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    couponCode,
    customer: Object.fromEntries(REQUIRED.map((field) => [field, String(body.customer[field]).trim()])),
    items: lines,
    missing: [],
    ...totals(lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0), couponCode),
  };
  own.orders.unshift(order);
  own.orders = own.orders.slice(0, 30);
  publish('order.created', { orderId: order.id, items: lines.map(({ sku, quantity }) => ({ sku, quantity })) });
  return [202, view(order)];
}

const view = ({ idempotencyKey, request, ...order }) => order;
const findOrder = (own, id) => {
  const order = own.orders.find((item) => item.id === id);
  if (!order) throw new Refusal(404, 'Pedido não encontrado');
  return order;
};

function cancel(order, { now, publish }, reason) {
  Object.assign(order, { status: 'CANCELLED', cancelReason: reason, updatedAt: new Date(now).toISOString() });
  publish('order.cancelled', { orderId: order.id, reason });
}

/** Só um pedido que ainda espera muda de estado. */
const settle = (status) => ({ own, now, publish }, { orderId, missing = [] }) => {
  const order = own.orders.find((item) => item.id === orderId);
  // A resposta chegou depois do cancelamento: avisa de novo, para a peça voltar à gaveta.
  if (order?.status === 'CANCELLED' && status === 'CONFIRMED') publish('order.cancelled', { orderId, reason: order.cancelReason });
  if (order?.status !== 'PENDING') return;
  Object.assign(order, {
    status,
    updatedAt: new Date(now).toISOString(),
    missing: missing.map((item) => ({ ...item, name: own.products.find(({ sku }) => sku === item.sku)?.name ?? item.sku })),
  });
};

const expired = (own, now) => own.orders.filter((order) => order.status === 'PENDING' && now - Date.parse(order.createdAt) > DEADLINE_MS);

export default {
  consumes: {
    'stock.reserved': settle('CONFIRMED'),
    'stock.rejected': settle('REJECTED'),
    'stock.changed': ({ own }, { items }) => items.forEach(({ sku, available }) => {
      const product = own.products.find((item) => item.sku === sku);
      if (product) product.available = available;
    }),
  },

  pending: (own, now) => expired(own, now).length > 0,
  tick: (context) => expired(context.own, context.now).forEach((order) => cancel(order, context, 'timeout')),

  routes: [
    ['GET', '/products', ({ own }) => [200, own.products]],
    ['POST', '/orders', createOrder],
    ['GET', '/orders/:id', ({ own }, { params }) => [200, view(findOrder(own, params.id))]],
    ['POST', '/orders/:id/cancel', (context, { params }) => {
      const order = findOrder(context.own, params.id);
      if (!['PENDING', 'CONFIRMED'].includes(order.status)) throw new Refusal(409, 'Este pedido já foi encerrado');
      cancel(order, context, 'customer');
      return [200, view(order)];
    }],
  ],

  seed: () => ({
    products: PRODUCTS.map(([sku, name, description, priceCents, category, rating, available]) => ({ sku, name, description, priceCents, category, rating, available })),
    orders: [],
  }),
};
