import type { OrderStatus } from '@/types/commerce';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending', paid: 'Paid', fulfilled: 'Shipped', completed: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded',
};

export function orderStatusChoices(status: OrderStatus): OrderStatus[] {
  return ({pending:['pending','paid','cancelled'],paid:['paid','fulfilled'],fulfilled:['fulfilled','completed'],completed:['completed'],cancelled:['cancelled'],refunded:['refunded']} as Record<OrderStatus,OrderStatus[]>)[status];
}

export function orderAdminError(error: unknown): string {
  const text = error instanceof Error ? error.message : '';
  if (/Aktive Providerzahlung/.test(text)) return 'There is an active provider payment. Check its status on the order page first; forced cancellation is unavailable.';
  if (/ohne Refund-Workflow|Bereits bezahlte/.test(text)) return 'A paid order cannot be cancelled directly. Issue a refund instead, or archive the order to hide it from the active list.';
  if (/Statusübergang/.test(text)) return 'This status transition is not allowed. Refresh the order and choose a valid action.';
  if (/nicht gefunden/.test(text)) return 'Order not found. Please refresh the list.';
  return 'Failed to save changes. Check your connection and try again.';
}
