import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { SERVICE } from './topology';

/** Envelope no formato CloudEvents 1.0. */
export interface Envelope<T = unknown> {
  specversion: '1.0';
  id: string;
  source: string;
  type: string;
  time: string;
  datacontenttype: 'application/json';
  correlationid: string;
  data: T;
}

const conversation = new AsyncLocalStorage<string>();

/** Mensagens publicadas dentro de `work` respondem à mesma conversa. */
export const inConversation = <T>(id: string, work: () => Promise<T>): Promise<T> => (
  conversation.run(id, work)
);

export const wrap = <T>(type: string, data: T): Envelope<T> => {
  const id = randomUUID();
  return {
    specversion: '1.0',
    id,
    source: `/garagem/${SERVICE}`,
    type,
    time: new Date().toISOString(),
    datacontenttype: 'application/json',
    correlationid: conversation.getStore() ?? id,
    data,
  };
};
