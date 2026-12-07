import { posRequest } from './pos';

export type OrderType = 'DINE_IN' | 'TO_GO';

export interface CounterLine {
  id: string;
  name: string;
  price: number;
  quantity: number;
  lineId?: string;
  itemStatus?: string;
}

export interface CounterOrder {
  sk: string;
  orderNumber: string;
  customerName: string | null;
  customerPhone: string | null;
  source: string;
  orderType: OrderType | null;
  tableNumber: string | number | null;
  status: string;
  paymentStatus: string | null;
  sentToKitchenAt: string | null;
  orderVersion: number | null;
  orderTime: string | null;
  grandTotal: number;
  items: CounterLine[];
}

export interface NewOrder {
  source: 'COUNTER';
  orderType: OrderType;
  tableNumber?: number;
  customerName: string;
  customerPhone?: string;
  items: { id: string; quantity: number }[];
}

const BASE = '/srt/v1/counter/orders';
const enc = encodeURIComponent;

export function listOrders(token: string, state: 'open' | 'past'): Promise<CounterOrder[]> {
  return posRequest<CounterOrder[]>(token, 'GET', `${BASE}?state=${state}`);
}

export function createOrder(token: string, order: NewOrder): Promise<CounterOrder> {
  return posRequest<CounterOrder>(token, 'POST', BASE, order);
}

export function replaceItems(token: string, sk: string, orderVersion: number, items: { id: string; quantity: number }[]): Promise<CounterOrder> {
  return posRequest<CounterOrder>(token, 'PUT', `${BASE}/${enc(sk)}/items`, { orderVersion, items });
}

export function holdOrder(token: string, sk: string): Promise<CounterOrder> {
  return posRequest<CounterOrder>(token, 'POST', `${BASE}/${enc(sk)}/hold`);
}

export function resumeOrder(token: string, sk: string): Promise<CounterOrder> {
  return posRequest<CounterOrder>(token, 'POST', `${BASE}/${enc(sk)}/resume`);
}

export function discardOrder(token: string, sk: string): Promise<CounterOrder> {
  return posRequest<CounterOrder>(token, 'POST', `${BASE}/${enc(sk)}/discard`);
}

export function sendOrder(token: string, sk: string, orderVersion: number): Promise<CounterOrder> {
  return posRequest<CounterOrder>(token, 'POST', `${BASE}/${enc(sk)}/send`, { orderVersion });
}

export function pickupOrder(token: string, sk: string): Promise<CounterOrder> {
  return posRequest<CounterOrder>(token, 'POST', `${BASE}/${enc(sk)}/pickup`);
}
