import { posRequest } from './pos';

export type ItemStatus = 'PENDING' | 'TICKED' | 'CLEARED';

export interface KitchenItem {
  lineId: string;
  name: string;
  quantity: number;
  itemStatus: ItemStatus;
  stationId: string | null;
}

export interface KitchenTicket {
  sk: string;
  orderNumber: string;
  source: string;
  orderType: string;
  tableNumber: string | null;
  customerName: string | null;
  status: string;
  orderTime: string | null;
  sentToKitchenAt: string | null;
  items: KitchenItem[];
}

const PAGE = 50;

/** Open orders already sent to the kitchen, oldest first. The server limits a station session to its own lines. */
export function getOpenTickets(token: string): Promise<KitchenTicket[]> {
  return posRequest<KitchenTicket[]>(token, 'GET', `/srt/v1/kitchen/orders?limit=${PAGE}`);
}

/** Finished kitchen orders of the current business day. */
export function getCompletedTickets(token: string): Promise<KitchenTicket[]> {
  return posRequest<KitchenTicket[]>(token, 'GET', `/srt/v1/kitchen/orders?completed=true&limit=${PAGE}`);
}

/** One step forward (tick, clear) or one step back (recall). The server rejects it with 409 if the item changed meanwhile. */
export function setItemStatus(token: string, sk: string, lineId: string, from: ItemStatus, to: ItemStatus): Promise<unknown> {
  return posRequest(token, 'PUT', `/srt/v1/kitchen/orders/${encodeURIComponent(sk)}/items/${encodeURIComponent(lineId)}/status`, { from, to });
}
