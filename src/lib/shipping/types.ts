export type ShipmentCarrier = 'austrian_post' | 'other';
export type ShippingNotificationStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'uncertain' | 'unavailable' | 'superseded';
export interface SaveOrderShipmentInput {
  orderId: string;
  trackingNumber: string;
  trackingUrl?: string | null;
  carrier?: ShipmentCarrier;
  actorId?: string | null;
  actorEmail?: string | null;
}
export interface ShippingHistoryEntry {
  id: string;
  kind: 'shipped' | 'tracking_updated';
  created_at: string;
  actor_email: string | null;
  old_data: Record<string, unknown>;
  new_data: Record<string, unknown>;
}
export interface ShippingAdminInfo {
  carrier: string | null;
  latestNotification: {
    eventId: string;
    status: ShippingNotificationStatus;
    lastError: string | null;
    sentAt: string | null;
  } | null;
  history: ShippingHistoryEntry[];
}
